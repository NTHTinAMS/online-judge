Lớp 11A2 đi dã ngoại và cô chủ nhiệm muốn ghép các bạn thành từng cặp để chia tiền ăn trưa. Mỗi bạn mang theo một số tiền $a_i$ (có thể âm nếu bạn ấy đang nợ quỹ lớp). Một cặp gọi là *tiết kiệm* nếu tổng tiền của hai bạn không vượt quá $k$.

Cho dãy $a_1, a_2, \dots, a_n$ và số nguyên $k$, hãy đếm số cặp chỉ số $(i, j)$ với $1 \le i < j \le n$ sao cho $a_i + a_j \le k$.

## Dữ liệu vào

Dòng đầu gồm hai số nguyên $n$, $k$ ($1 \le n \le 2 \cdot 10^5$, $|k| \le 2 \cdot 10^9$).

Dòng thứ hai gồm $n$ số nguyên $a_1, \dots, a_n$ ($|a_i| \le 10^9$).

## Kết quả

In ra một số nguyên duy nhất là số cặp tiết kiệm. Lưu ý kết quả có thể vượt quá $2^{31}$.

## Ví dụ

Input 1:

```
5 6
1 5 2 4 3
```

Output 1:

```
6
```

Input 2:

```
3 0
-1 1 2
```

Output 2:

```
1
```

Ở ví dụ 1, các cặp tiết kiệm là $(1, 2)$, $(1, 3)$, $(1, 4)$, $(1, 5)$, $(3, 4)$ và $(3, 5)$.

## Subtask

- **Subtask 1** (40 điểm): $n \le 10^3$ và $a_i \ge 0$.
- **Subtask 2** (60 điểm): không có ràng buộc gì thêm.
