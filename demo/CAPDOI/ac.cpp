#include <bits/stdc++.h>
using namespace std;
int main() {
    int n; long long k;
    scanf("%d %lld", &n, &k);
    vector<long long> a(n);
    for (auto &x : a) scanf("%lld", &x);
    sort(a.begin(), a.end());
    long long cnt = 0;
    int j = n - 1;
    for (int i = 0; i < n; i++) {
        while (j >= 0 && a[i] + a[j] > k) j--;
        // a[0..j] pair with a[i]; count only partners with index > i
        cnt += max(0, j - i);
    }
    printf("%lld\n", cnt);
}
