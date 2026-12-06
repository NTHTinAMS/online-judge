import base64, json, os, resource, signal, subprocess, sys, time
from itertools import zip_longest

NOBODY = 65534
BOX = '/work/box'
OUT = '/work/out'  # outside BOX in a root-owned dir: the program cannot swap it for a symlink to /secret
ENV = {'PATH': '/usr/local/bin:/usr/bin:/bin', 'TMPDIR': '/tmp', 'LANG': 'C.UTF-8'}
LANGS = {  # lang -> (file, compile command, run command)
    'cpp17': ('main.cpp', ['g++', '-O2', '-pipe', '-std=c++17', '-o', 'main', 'main.cpp'], ['/work/box/main']),
    'cpp20': ('main.cpp', ['g++', '-O2', '-pipe', '-std=c++20', '-o', 'main', 'main.cpp'], ['/work/box/main']),
    'py3': ('main.py', ['python3', '-m', 'py_compile', 'main.py'], ['python3', '/work/box/main.py']),
}

job = json.load(open('/secret/job/job.json'))
mem = job.get('memory_mb', 256)


def emit(**o):
    print(json.dumps(o), flush=True)


def drop():  # preexec_fn: runs in the child before exec
    with open('/proc/self/oom_score_adj', 'w') as f:
        f.write('1000')  # the OOM killer picks the program, never the runner
    resource.setrlimit(resource.RLIMIT_FSIZE, (64 << 20, 64 << 20))
    resource.setrlimit(resource.RLIMIT_STACK, (mem << 20, mem << 20))
    os.setgroups([])
    os.setgid(NOBODY)
    os.setuid(NOBODY)


def killall():
    # As root, kill(-1) hits every process but us and pid 1; no fork needed, so a fork bomb at the
    # pids limit cannot stop it. Orphans reparent to us (we are pid 1, no --init), so reap them all.
    while True:
        try:
            os.kill(-1, signal.SIGKILL)
        except ProcessLookupError:
            pass
        try:
            os.waitpid(-1, 0)
        except ChildProcessError:
            return


def compile_src(cmd, name, src, limit=10):
    with open(f'{BOX}/{name}', 'wb') as f:
        f.write(src)
    try:
        r = subprocess.run(cmd, cwd=BOX, env=ENV, preexec_fn=drop, stdin=subprocess.DEVNULL,
                           stdout=subprocess.PIPE, stderr=subprocess.STDOUT, timeout=limit)
        log = None if r.returncode == 0 else r.stdout[:16384].decode(errors='replace')
    except subprocess.TimeoutExpired:
        log = f'Biên dịch quá {limit} giây'
    killall()
    return log


def tokens(path):  # whitespace tokens read in chunks, so a 64 MB output cannot blow up memory
    with open(path, 'rb') as f:
        rest = b''
        while chunk := f.read(1 << 20):
            parts = (rest + chunk).split()
            rest = b'' if chunk[-1:].isspace() else parts.pop()
            yield from parts
        if rest:
            yield rest


def compare(inp, ans):
    if not job.get('checker'):
        same = all(a == b for a, b in zip_longest(tokens(OUT), tokens(ans)))
        return ('AC' if same else 'WA'), ''
    try:
        r = subprocess.run(['/secret/checker', inp, OUT, ans], stdin=subprocess.DEVNULL,
                           stdout=subprocess.DEVNULL, stderr=subprocess.PIPE, timeout=10)
    except subprocess.TimeoutExpired:
        return 'IE', 'Checker chạy quá 10 giây'
    note = r.stderr.decode(errors='replace').strip().split('\n')[0][:200]
    return {0: 'AC', 1: 'WA', 2: 'WA', 7: 'WA'}.get(r.returncode, 'IE'), note


def cpu(ru):
    return ru.ru_utime + ru.ru_stime


def judge(cmd, base):
    try:
        os.unlink(OUT)  # a test that fails before running must not show the previous test's output
    except FileNotFoundError:
        pass
    before = resource.getrusage(resource.RUSAGE_CHILDREN)
    try:
        with open(base + '.in', 'rb') as inp, open(OUT, 'wb') as out:
            p = subprocess.Popen(cmd, stdin=inp, stdout=out, stderr=subprocess.DEVNULL, cwd=BOX, env=ENV, preexec_fn=drop)
        deadline = time.monotonic() + (3 * job['time_ms'] + 1000) / 1000
        timed_out = False
        while True:
            pid, status, ru = os.wait4(p.pid, os.WNOHANG)
            if pid:
                break
            if time.monotonic() > deadline:
                timed_out = True
                os.kill(-1, signal.SIGKILL)
                pid, status, ru = os.wait4(p.pid, 0)
                break
            time.sleep(0.01)
        p.returncode = status  # we reaped it; stop Popen from ever waiting on a recycled pid
    finally:
        killall()  # before comparing: a surviving child still holds the stdout fd
    # CPU of the program plus every child it forked: all of them are reaped by now (orphans by killall)
    used = cpu(resource.getrusage(resource.RUSAGE_CHILDREN)) - cpu(before)
    # shortcut: maxrss is the main process only, so forked children are bounded just by the container
    # cgroup (memory_mb + 256 MB); upgrade to a per-test cgroup memory.peak if that matters.
    res = {'time_ms': int(used * 1000), 'mem_kb': ru.ru_maxrss, 'note': ''}
    sig = os.WTERMSIG(status) if os.WIFSIGNALED(status) else 0
    if timed_out or res['time_ms'] > job['time_ms']:
        res['v'] = 'TLE'
    elif res['mem_kb'] > mem * 1024 or sig == signal.SIGKILL:
        res['v'] = 'MLE'
    elif sig == signal.SIGXFSZ or os.path.getsize(OUT) >= 64 << 20:  # CPython ignores SIGXFSZ and exits 1
        res['v'] = 'WA'
    elif sig or os.WEXITSTATUS(status):
        res['v'] = 'RE'
    else:
        res['v'], res['note'] = compare(base + '.in', base + '.out')
    return res


os.chmod('/work', 0o755)  # tmpfs defaults to 1777; nobody must not create or replace files beside BOX
os.mkdir(BOX)
os.chown(BOX, NOBODY, NOBODY)
src = open('/secret/job/source', 'rb').read()

if job.get('compile_checker'):
    log = compile_src(['g++', '-O2', '-pipe', '-std=c++17', '-o', 'checker', 'checker.cpp'], 'checker.cpp', src, 30)  # testlib.h is slow to compile
    if log is None:
        emit(checker=base64.b64encode(open(f'{BOX}/checker', 'rb').read()).decode())
    else:
        emit(compile='error', log=log)
    sys.exit()

name, build, run = LANGS[job['lang']]
log = compile_src(build, name, src)
if log is not None:
    emit(compile='error', log=log)
    sys.exit()
emit(compile='ok')

hidden_ran = False  # after a hidden test, /work/box, /tmp and /dev/shm may hold its input: never show `out` again
for g, grp in enumerate(job['groups']):
    failed = False
    for t in range(1, grp['tests'] + 1):
        if failed and grp.get('batch', True):  # batch: the rest of a failed subtask is skipped
            emit(g=g, t=t, v='SK', time_ms=0, mem_kb=0, note='')
            continue
        hidden_ran = hidden_ran or not grp['sample']
        try:
            res = judge(run, f"/secret/tests/{grp['dir']}/{t}")
        except Exception as e:
            res = {'v': 'IE', 'time_ms': 0, 'mem_kb': 0, 'note': str(e)[:200]}
        if res['v'] != 'AC':
            failed = True
            if not hidden_ran and os.path.exists(OUT):
                res['out'] = open(OUT, 'rb').read(65536).decode(errors='replace')
        emit(g=g, t=t, v=res.pop('v'), **res)
emit(done=True)
