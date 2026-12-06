import sys
from bisect import bisect_right
def main():
    d = sys.stdin.buffer.read().split()
    n, k = int(d[0]), int(d[1])
    a = sorted(map(int, d[2:2 + n]))
    cnt = 0
    for i, x in enumerate(a):
        # partners with index > i and a[j] <= k - x
        cnt += max(0, bisect_right(a, k - x) - i - 1)
    print(cnt)
main()
