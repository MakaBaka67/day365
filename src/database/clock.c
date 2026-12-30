// Gives a database in a container the simulated time. This file is built twice:
//   as a library that is loaded into the database and moves the clock it reads, and
//   as the program that starts the database and listens for the time (-DSERVER).
// Both share one number: how far simulated time is ahead of real time, in nanoseconds.
#define _GNU_SOURCE
#include <errno.h>
#include <fcntl.h>
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <sys/mman.h>
#include <time.h>
#include <unistd.h>
#define SHARED "/dev/shm/day365"
#define SECOND 1000000000LL

static _Atomic int64_t *shared(int flags, int prot) {
  int fd = open(SHARED, flags | O_CLOEXEC, 0644);
  if (fd < 0) return NULL;
  if (flags & O_CREAT && ftruncate(fd, sizeof(int64_t))) return NULL;
  void *p = mmap(NULL, sizeof(int64_t), prot, MAP_SHARED, fd, 0);
  close(fd);
  return p == MAP_FAILED ? NULL : p;
}

#ifdef SERVER
#include <netinet/in.h>
#include <netinet/tcp.h>
#include <signal.h>
#include <sys/socket.h>

// One line in, one line out. "5000" asks for at least 5000 ms ahead: time never goes back when several processes
// of the app ask. "=5000" sets it. Only Day365 itself does that, before the app starts, and when it leaves the
// database stops too.
static void serve(int c, _Atomic int64_t *ahead) {
  FILE *in = fdopen(c, "r");
  char line[64];
  int owner = 0;
  while (in && fgets(line, sizeof line, in)) {
    int set = line[0] == '=';
    int64_t to = atoll(line + set) * 1000000, now = *ahead;
    owner |= set;
    if (set) *ahead = to;
    else while (to > now && !__atomic_compare_exchange_n((int64_t *)ahead, &now, to, 0, __ATOMIC_SEQ_CST, __ATOMIC_SEQ_CST)) {}
    int n = snprintf(line, sizeof line, "%lld\n", (long long)(*ahead / 1000000));
    if (write(c, line, n) != n) break;
  }
  if (owner) { kill(1, SIGTERM); sleep(1); kill(1, SIGINT); } // PostgreSQL waits for its clients until the second one
}

int main(int argc, char **argv) {
  _Atomic int64_t *ahead = shared(O_RDWR | O_CREAT, PROT_READ | PROT_WRITE);
  const char *start = getenv("DAY365_AHEAD");
  int s = socket(AF_INET, SOCK_STREAM | SOCK_CLOEXEC, 0), one = 1;
  struct sockaddr_in a = { .sin_family = AF_INET, .sin_port = htons(3650) };
  if (argc < 2 || !ahead || bind(s, (struct sockaddr *)&a, sizeof a) || listen(s, 64)) { perror("day365 clock"); return 1; }
  *ahead = (start ? atoll(start) : 0) * 1000000;
  if (fork() == 0) {
    signal(SIGCHLD, SIG_IGN);
    signal(SIGPIPE, SIG_IGN);
    for (;;) {
      int c = accept(s, NULL, NULL);
      if (c < 0) continue;
      setsockopt(c, IPPROTO_TCP, TCP_NODELAY, &one, sizeof one);
      if (fork() == 0) { close(s); serve(c, ahead); _exit(0); }
      close(c);
    }
  }
  setenv("LD_PRELOAD", "/day365/clock.so", 1);
  execvp(argv[1], argv + 1);
  perror(argv[1]);
  return 1;
}

#else
#include <dlfcn.h>
#include <pthread.h>
#include <semaphore.h>
#include <sys/syscall.h>
#include <sys/time.h>

static _Atomic int64_t *ahead;
__attribute__((constructor)) static void load(void) { if (!ahead) ahead = shared(O_RDONLY, PROT_READ); }
static int64_t skew(void) { return ahead ? *ahead : 0; }

static struct timespec add(struct timespec t, int64_t ns) {
  int64_t s = t.tv_sec + ns / SECOND, n = t.tv_nsec + ns % SECOND;
  if (n < 0) { n += SECOND; s--; } else if (n >= SECOND) { n -= SECOND; s++; }
  return (struct timespec){ .tv_sec = s, .tv_nsec = n };
}

int clock_gettime(clockid_t id, struct timespec *t) {
  int r = syscall(SYS_clock_gettime, id, t);
  if (!r && (id == CLOCK_REALTIME || id == CLOCK_REALTIME_COARSE)) *t = add(*t, skew());
  return r;
}
int gettimeofday(struct timeval *restrict v, void *restrict zone) {
  struct timespec t;
  (void)zone;
  clock_gettime(CLOCK_REALTIME, &t);
  v->tv_sec = t.tv_sec;
  v->tv_usec = t.tv_nsec / 1000;
  return 0;
}
time_t time(time_t *out) {
  struct timespec t;
  clock_gettime(CLOCK_REALTIME, &t);
  if (out) *out = t.tv_sec;
  return t.tv_sec;
}
int timespec_get(struct timespec *t, int base) {
  return base == TIME_UTC && !clock_gettime(CLOCK_REALTIME, t) ? base : 0;
}

// "Wait until 12:00" is a simulated time, but the kernel waits in real time. A deadline on the other clock, which
// counts from the start of the computer, is a small number and stays as it is.
static struct timespec real(const struct timespec *t) { return t->tv_sec > 500000000 ? add(*t, -skew()) : *t; }
static void *next(const char *name) {
  void *f = dlvsym(RTLD_NEXT, name, "GLIBC_2.3.2"); // on x86 the plain name can be the version from before 2003
  return f ? f : dlsym(RTLD_NEXT, name);
}
#define WAIT(name, args, call)                                       \
  int name args {                                                    \
    static int(*_Atomic f) args;                                     \
    if (!f) f = next(#name);                                         \
    struct timespec r = real(t);                                     \
    t = &r;                                                          \
    return f call;                                                   \
  }
WAIT(pthread_cond_timedwait, (pthread_cond_t *restrict c, pthread_mutex_t *restrict m, const struct timespec *restrict t), (c, m, t))
WAIT(pthread_cond_clockwait, (pthread_cond_t *restrict c, pthread_mutex_t *restrict m, clockid_t id, const struct timespec *restrict t), (c, m, id, t))
WAIT(pthread_mutex_timedlock, (pthread_mutex_t *restrict m, const struct timespec *restrict t), (m, t))
WAIT(pthread_rwlock_timedrdlock, (pthread_rwlock_t *restrict l, const struct timespec *restrict t), (l, t))
WAIT(pthread_rwlock_timedwrlock, (pthread_rwlock_t *restrict l, const struct timespec *restrict t), (l, t))
WAIT(sem_timedwait, (sem_t *restrict s, const struct timespec *restrict t), (s, t))
#endif
