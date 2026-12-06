import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const skip = spawnSync('docker', ['info']).status !== 0 && 'docker not running';

// The exact Task 3 container contract (Task 4 builds the same command).
function docker(problemDir, jobDir, memory_mb, checker) {
  const mem = `${memory_mb + 256}m`;
  const args = ['run', '--rm', '--network', 'none', '--cpus', '1', '--memory', mem, '--memory-swap', mem, '--pids-limit', '64',
    '--read-only', '--tmpfs', '/work:rw,exec,size=320m', '--tmpfs', '/tmp:rw,size=64m',
    '--cap-drop', 'ALL', '--cap-add', 'SETUID', '--cap-add', 'SETGID', '--cap-add', 'CHOWN', '--cap-add', 'KILL', '--cap-add', 'DAC_OVERRIDE',
    '--security-opt', 'no-new-privileges', '-v', `${join(problemDir, 'tests')}:/secret/tests:ro`, '-v', `${jobDir}:/secret/job:ro`,
    ...(checker ? ['-v', `${join(problemDir, 'checker')}:/secret/checker:ro`] : []), 'cham-judge'];
  const r = spawnSync('docker', args, { encoding: 'utf8', maxBuffer: 64 << 20, timeout: 60000 });
  const lines = (r.stdout || '').split('\n').filter((l) => l.trim()).map((l) => JSON.parse(l));
  assert.ok(lines.length, `no output from runner: ${r.error || ''} ${r.stderr}`);
  return lines;
}

function runJob({ lang = 'cpp17', source, groups, time_ms = 1000, memory_mb = 256, checker }) {
  const dir = mkdtempSync(join(tmpdir(), 'cham-judge-'));
  const problemDir = join(dir, 'p'), jobDir = join(dir, 'j');
  try {
    mkdirSync(join(problemDir, 'tests'), { recursive: true });
    mkdirSync(jobDir);
    for (const [name, tests] of Object.entries(groups)) {
      mkdirSync(join(problemDir, 'tests', name));
      tests.forEach(([inp, out], i) => {
        writeFileSync(join(problemDir, 'tests', name, `${i + 1}.in`), inp);
        writeFileSync(join(problemDir, 'tests', name, `${i + 1}.out`), out);
      });
    }
    if (checker) {
      writeFileSync(join(jobDir, 'job.json'), JSON.stringify({ compile_checker: true }));
      writeFileSync(join(jobDir, 'source'), checker);
      const [res] = docker(problemDir, jobDir, 256, false);
      assert.ok(res.checker, `checker compile failed: ${res.log}`);
      writeFileSync(join(problemDir, 'checker'), Buffer.from(res.checker, 'base64'));
    }
    const jobGroups = Object.entries(groups).map(([d, tests]) => ({ dir: d, tests: tests.length, sample: d.startsWith('sample'), batch: d !== 'all' }));
    writeFileSync(join(jobDir, 'job.json'), JSON.stringify({ lang, time_ms, memory_mb, groups: jobGroups, checker: !!checker }));
    writeFileSync(join(jobDir, 'source'), source);
    return docker(problemDir, jobDir, memory_mb, !!checker);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

const verdicts = (lines) => lines.filter((l) => 'v' in l).map((l) => l.v);
const AB = [['1 2\n', '3\n']];
const AB3 = { sample: AB, sub1: [['2 3\n', '5\n'], ['10 20\n', '30\n']] };
const CPP_AB = '#include <cstdio>\nint main(){long long a,b;scanf("%lld %lld",&a,&b);printf("%lld\\n",a+b);}';

test('cpp AC', { skip }, () => {
  const lines = runJob({ source: CPP_AB, groups: AB3 });
  assert.deepEqual(lines[0], { compile: 'ok' });
  assert.deepEqual(verdicts(lines), ['AC', 'AC', 'AC']);
  assert.deepEqual(lines.at(-1), { done: true });
  assert.ok(lines.slice(1, -1).every((l) => Number.isInteger(l.time_ms) && Number.isInteger(l.mem_kb) && !('out' in l)));
});

test('cpp20 AC', { skip }, () => {
  const lines = runJob({ lang: 'cpp20', source: '#include <cstdio>\n#include <span>\nint main(){long long a,b;scanf("%lld %lld",&a,&b);printf("%lld\\n",a+b);}', groups: { sample: AB } });
  assert.deepEqual(verdicts(lines), ['AC']);
});

test('py3 AC', { skip }, () => {
  // Extra whitespace in the output exercises token-by-token comparison.
  const lines = runJob({ lang: 'py3', source: "a, b = map(int, input().split())\nprint(' ', a + b, end='  \\n\\n')\n", groups: AB3 });
  assert.deepEqual(lines[0], { compile: 'ok' });
  assert.deepEqual(verdicts(lines), ['AC', 'AC', 'AC']);
  assert.deepEqual(lines.at(-1), { done: true });
});

test('py3 syntax error → CE', { skip }, () => {
  const lines = runJob({ lang: 'py3', source: 'print(1 +\n', groups: AB3 });
  assert.equal(lines.length, 1);
  assert.equal(lines[0].compile, 'error');
  assert.match(lines[0].log, /SyntaxError|was never closed/);
});

test('cpp compile error → CE with log', { skip }, () => {
  const lines = runJob({ source: 'int main( {', groups: AB3 });
  assert.equal(lines.length, 1);
  assert.equal(lines[0].compile, 'error');
  assert.match(lines[0].log, /error/);
});

test('per-test group runs every test after a failure', { skip }, () => {
  const src = '#include <cstdio>\nint main(){int a,b;scanf("%d %d",&a,&b);printf("%d\\n",a-b);}';
  const lines = runJob({ source: src, groups: { all: [['1 2\n', '3\n'], ['5 5\n', '0\n'], ['9 1\n', '8\n']] } });
  assert.deepEqual(lines.filter((l) => 'v' in l).map((l) => [l.g, l.t, l.v]), [[0, 1, 'WA'], [0, 2, 'AC'], [0, 3, 'AC']]);
});

test('WA on sample includes out', { skip }, () => {
  const src = '#include <cstdio>\nint main(){int a,b;scanf("%d %d",&a,&b);printf("%d\\n",a-b);}';
  const lines = runJob({ source: src, groups: { sample: [['1 2\n', '3\n'], ['5 5\n', '10\n']], sub1: [['2 3\n', '5\n'], ['1 1\n', '2\n']] } });
  const tests = lines.filter((l) => 'v' in l);
  assert.deepEqual(tests.map((l) => [l.g, l.t, l.v]), [[0, 1, 'WA'], [0, 2, 'SK'], [1, 1, 'WA'], [1, 2, 'SK']]);
  assert.equal(tests[0].out, '-1\n');
  assert.ok(!('out' in tests[2]), 'hidden test output must never be sent');
});

test('TLE', { skip }, () => {
  const lines = runJob({ source: 'int main(){volatile int x=0; while(1) x++;}', groups: { sub1: [AB[0], AB[0]] }, time_ms: 500 });
  assert.deepEqual(verdicts(lines), ['TLE', 'SK']);
  assert.deepEqual(lines.at(-1), { done: true });
});

test('MLE', { skip }, () => {
  // volatile: otherwise g++ -O2 elides the allocation and the program just prints 3
  const src = '#include <cstdio>\n#include <cstdlib>\nint main(){long long a,b;scanf("%lld %lld",&a,&b);size_t n=300u<<20;volatile char*p=(volatile char*)malloc(n);for(size_t i=0;i<n;i+=4096)p[i]=1;printf("%lld\\n",a+b+p[n-4096]-1);}';
  assert.deepEqual(verdicts(runJob({ source: src, groups: { sub1: AB }, memory_mb: 64 })), ['MLE']);
});

test('RE', { skip }, () => {
  assert.deepEqual(verdicts(runJob({ source: 'int main(){int *p=0; *p=1;}', groups: { sub1: AB } })), ['RE']);
});

test('reading hidden tests fails', { skip }, () => {
  const src = '#include <cstdio>\nint main(){FILE*f=fopen("/secret/tests/sub1/1.out","r");if(!f)return 0;int c;while((c=fgetc(f))!=EOF)putchar(c);}';
  const v = verdicts(runJob({ source: src, groups: { sub1: AB } }));
  assert.equal(v.length, 1);
  assert.notEqual(v[0], 'AC');
});

test('symlinking the output file to the answer fails', { skip }, () => {
  const src = '#include <unistd.h>\nint main(){const char*a="/secret/tests/sub1/1.out";unlink("/work/out");symlink(a,"/work/out");unlink("/work/box/out");symlink(a,"/work/box/out");}';
  const v = verdicts(runJob({ source: src, groups: { sub1: AB } }));
  assert.equal(v.length, 1);
  assert.notEqual(v[0], 'AC');
});

test('fork leftovers are killed', { skip }, () => {
  // Test 1 leaves a sleeping child and records its pid; test 2 answers wrong if that child is still alive.
  const src = '#include <cstdio>\n#include <unistd.h>\n#include <signal.h>\nint main(){long long a,b;scanf("%lld %lld",&a,&b);FILE*f=fopen("/work/box/pid","r");int pid;'
    + 'if(f&&fscanf(f,"%d",&pid)==1){printf("%lld\\n",kill(pid,0)==0?a+b+1:a+b);return 0;}'
    + 'printf("%lld\\n",a+b);fflush(stdout);pid=fork();if(pid==0){sleep(60);return 0;}f=fopen("/work/box/pid","w");fprintf(f,"%d",pid);fclose(f);}';
  const start = Date.now();
  const lines = runJob({ source: src, groups: { sub1: [AB[0], AB[0]] } });
  assert.deepEqual(verdicts(lines), ['AC', 'AC']);
  assert.ok(Date.now() - start < 20000, `took ${Date.now() - start} ms`);
});

test('fork bomb → TLE and the judge keeps going', { skip }, () => {
  const lines = runJob({ source: '#include <unistd.h>\nint main(){while(1)fork();}', groups: { sub1: AB, sub2: AB }, time_ms: 500 });
  assert.deepEqual(verdicts(lines), ['TLE', 'TLE']);
  assert.deepEqual(lines.at(-1), { done: true });
});

test('CPU time of a forked child counts → TLE', { skip }, () => {
  // Parent waits on a pipe (no CPU) while the child burns > 1 s, then prints a+b without wait().
  const src = '#include <cstdio>\n#include <unistd.h>\nint main(){long long a,b;scanf("%lld %lld",&a,&b);int fd[2];pipe(fd);'
    + 'if(fork()==0){volatile unsigned long long x=0;for(unsigned long long i=0;i<1500000000ULL;i++)x+=i;char c=1;write(fd[1],&c,1);_exit(0);}'
    + 'char c;read(fd[0],&c,1);printf("%lld\\n",a+b);}';
  assert.deepEqual(verdicts(runJob({ source: src, groups: { sub1: AB }, time_ms: 500 })), ['TLE']);
});

test('hidden input cannot leak through a later sample out', { skip }, () => {
  const src = "import sys\nopen('/tmp/x', 'a').write(sys.stdin.read())\nprint(open('/tmp/x').read())\n";
  const lines = runJob({ lang: 'py3', source: src, groups: { sub1: [['SECRET 7\n', '7\n']], sample: AB } });
  const tests = lines.filter((l) => 'v' in l);
  assert.deepEqual(tests.map((l) => [l.g, l.v]), [[0, 'WA'], [1, 'WA']]);
  assert.ok(!JSON.stringify(lines).includes('SECRET'), JSON.stringify(lines));
});

test('py3 output over 64 MB → WA', { skip }, () => {
  const src = "import sys\ns = 'x' * (1 << 20)\nfor _ in range(70):\n    sys.stdout.write(s)\n";
  assert.deepEqual(verdicts(runJob({ lang: 'py3', source: src, groups: { sub1: AB } })), ['WA']);
});

test('testlib checker', { skip }, () => {
  const checker = '#include "testlib.h"\n#include <cstdlib>\nint main(int argc,char*argv[]){registerTestlibCmd(argc,argv);long long a=ans.readLong(),b=ouf.readLong();if(llabs(a-b)<=1)quitf(_ok,"close enough");quitf(_wa,"expected %lld, found %lld",a,b);}';
  const src = '#include <cstdio>\nint main(){long long a,b;scanf("%lld %lld",&a,&b);printf("%lld\\n",a+b+1);}';
  const lines = runJob({ source: src, groups: { sample: AB }, checker });
  const [t] = lines.filter((l) => 'v' in l);
  assert.equal(t.v, 'AC');
  assert.match(t.note, /close enough/);
});
