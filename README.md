# Chấm — hệ thống chấm bài cho một lớp học

Một chương trình Node duy nhất, không cần cài thư viện (`npm install` không cần chạy). Bài nộp C++17, C++20 và Python 3 được chấm trong Docker.

## Cần có

| Phần mềm | Ghi chú |
|---|---|
| **Node.js 26** trở lên | Kiểm tra: `node --version` |
| **Docker Desktop** | Phải **đang chạy** thì mới chấm được bài |

## Cài lần đầu

Mở PowerShell trong thư mục dự án:

```powershell
cd "D:\Claude Code\Projects\online-judge"
```

1. Bật Docker Desktop, đợi biểu tượng cá voi báo "Engine running".
2. Build image chấm bài (chỉ cần làm một lần, mất vài phút):

   ```powershell
   npm run judge-image
   ```

3. Chạy server:

   ```powershell
   npm start
   ```

   Mở http://localhost:3000.
4. Đăng ký một tài khoản trên web (ví dụ `thay`), rồi mở **terminal thứ hai** và cấp quyền giáo viên:

   ```powershell
   node cli.js setter thay
   ```

   Tải lại trang sẽ thấy mục **Quản trị**.
5. (Tuỳ chọn) Nạp bài demo "Cặp đôi tiết kiệm" (CAPDOI) có sẵn đề, test và lời giải mẫu trong `demo/CAPDOI/`:

   ```powershell
   node cli.js demo
   ```

## Chạy lại sau khi tắt máy / tắt server

Dữ liệu vẫn còn nguyên, chỉ cần:

1. Bật **Docker Desktop** và đợi nó chạy xong.
2. Kiểm tra image chấm bài vẫn còn:

   ```powershell
   docker image ls cham-judge
   ```

   Nếu danh sách trống (ví dụ sau khi gỡ/đặt lại Docker), build lại: `npm run judge-image`.
3. Chạy server:

   ```powershell
   npm start
   ```

4. Mở http://localhost:3000. Không cần đăng ký hay cấp quyền lại.

Khi server khởi động lại, các bài đang chấm dở được tự động đưa lại vào hàng chờ, và container chấm cũ còn sót được dọn đi.

**Dừng server:** bấm `Ctrl+C` trong cửa sổ đang chạy `npm start`.

## Dữ liệu nằm ở đâu

| Thứ | Vị trí |
|---|---|
| Cơ sở dữ liệu (tài khoản, bài, bài nộp, contest) | `data/cham.db` |
| Test, checker, ảnh đề bài | `data/problems/<id>/` |

- **Sao lưu:** tắt server rồi sao chép cả thư mục `data/`.
- **Xoá sạch làm lại từ đầu:** tắt server, xoá thư mục `data/`, chạy lại `npm start` (phải đăng ký và cấp quyền giáo viên lại).
- Đổi vị trí: đặt biến môi trường `CHAM_DB` (file .db) và `CHAM_DATA` (thư mục dữ liệu) trước khi chạy; nếu đặt, hãy đặt cùng giá trị ở terminal thứ hai trước khi chạy `node cli.js setter` / `node cli.js demo`. Đổi cổng: `PORT`.

  ```powershell
  $env:PORT = "8080"; npm start
  ```

## Cho học sinh trong lớp truy cập

Server nghe trên mọi địa chỉ của máy. Học sinh cùng mạng LAN mở `http://<IP máy giáo viên>:3000` (xem IP bằng `ipconfig`). Lần đầu Windows có thể hỏi cho phép Node qua tường lửa — chọn **Private network**. Server chạy HTTP thường, chỉ nên dùng trong mạng lớp học.

## Giới hạn cần biết

- Mã nguồn tối đa 64 KB; output quá 64 MB tính là sai kết quả.
- File zip test tối đa 256 MB sau giải nén; ảnh đề bài tối đa 5 MB. Zip lớn tải qua mạng chậm có thể bị ngắt sau 5 phút — nên tải lên ngay trên máy chạy server.
- Zip test, mỗi test là cặp `N.in` (hoặc `N.inp`) / `N.out`. Có hai cách chấm, tự chọn theo cách bạn xếp file:
  - **Theo subtask:** chia test vào thư mục `sub1/`, `sub2/`… (số trong tên thư mục là số subtask). Subtask chỉ được điểm khi đúng hết; sai một test thì các test sau trong subtask được bỏ qua.
  - **Từng test** (như DMOJ không batch): zip không có thư mục `sub…`. Hệ thống quét cả zip, ghép mỗi file `.in`/`.inp` với file `.out` cùng tên, xếp kiểu nào cũng được (`1.in`, `test01/01.inp`, `Test1/BAI.INP`…), test xếp theo thứ tự tên. Chấm hết mọi test; chỉ cần đặt điểm tổng (mặc định 100): đúng bao nhiêu % số test thì được bấy nhiêu % điểm (lấy 2 chữ số thập phân).
  - Có thư mục `sub…` thì mọi test phải nằm trong thư mục (không để test ở gốc zip). Thư mục `sample/` (tùy chọn) là ví dụ, không tính điểm; `checker.cpp` (testlib) ở gốc nếu cần checker. Thư mục rỗng bị bỏ qua và có cảnh báo.
- Sau khi cập nhật code có đổi thư mục `judge/`, chạy lại `npm run judge-image`.
- Chấm lần lượt từng bài một; mỗi bài mất khoảng 1–3 giây, nên 40 bài nộp cùng lúc sẽ xếp hàng vài phút.
- Nếu Docker Desktop tắt, mọi bài nộp trong lúc đó đều nhận "Lỗi hệ thống" — bật Docker rồi vào **Quản trị → Bài nộp**, lọc Kết quả = Lỗi hệ thống và bấm **Chấm lại tất cả theo bộ lọc**.
- Mỗi lần khởi động, server xoá mọi container Docker tên `cham-*`: đừng chạy hai server Chấm trên cùng một máy.

## Cho người phát triển

```powershell
npm test
```

Chạy toàn bộ test (`node --test`). Các test Docker tự bỏ qua nếu Docker không chạy. Hướng dẫn kiểm thử bằng tay: [TESTING.md](TESTING.md).
