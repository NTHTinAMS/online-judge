# Hướng dẫn test tay Chấm

Làm theo thứ tự từ trên xuống. Mỗi bước ghi **Mong đợi** là điều bạn phải thấy; khác đi là lỗi.

## 0. Chuẩn bị

1. Bật Docker Desktop. Chạy server theo [README.md](README.md) (`npm start`).
2. Dùng hai trình duyệt (hoặc một cửa sổ thường + một cửa sổ ẩn danh) để đóng vai **giáo viên** và **học sinh** cùng lúc.
3. Muốn bắt đầu từ dữ liệu trống: tắt server, đổi tên thư mục `data/` thành `data-cu/`, chạy lại.

## 1. Tài khoản

| Bước | Mong đợi |
|---|---|
| Vào `/register`, tên đăng nhập `AB` | Báo lỗi tiếng Việt ngay dưới ô, giữ nguyên các ô đã nhập |
| Đăng ký `thay` (mật khẩu ≥ 6 ký tự) | Chuyển sang trang Bài tập, góc phải có avatar |
| Đăng ký trùng `thay` ở trình duyệt kia | "Tên đăng nhập đã có người dùng" |
| Đăng ký học sinh `hs1`, họ tên `<b>Minh</b>` | Tên hiện nguyên văn `<b>Minh</b>`, không in đậm |
| Đã đăng nhập mà mở `/login` | Bị chuyển về trang Bài tập |
| Đăng xuất rồi đăng nhập lại | Vào được |
| Nút mặt trời/mặt trăng trên thanh trên | Đổi sáng/tối, tải lại trang vẫn giữ |
| Thu cửa sổ thật hẹp (điện thoại) | Có nút menu; menu mở/đóng được |
| Bấm phím `/` | Con trỏ nhảy vào ô tìm kiếm |

Cấp quyền giáo viên: `node cli.js setter thay`, tải lại → thấy **Quản trị**.

## 2. Bài demo và chấm bài

1. Chạy `node cli.js demo` (chạy lần hai: báo đã có, không tạo trùng).
2. Học sinh mở **Bài tập** → **CAPDOI**.

| Bước | Mong đợi |
|---|---|
| Xem đề | Có tiêu đề mục (`##`), công thức toán, khung Input/Output ví dụ có viền, bảng subtask có điểm |
| Editor | Code có màu; Tab chèn 4 dấu cách; kéo vạch chia giữa đề và editor; kéo cạnh dưới editor để đổi chiều cao; tải lại trang vẫn giữ kích thước |
| Đổi ngôn ngữ | Màu đổi theo ngôn ngữ; bản nháp riêng cho từng ngôn ngữ, tải lại vẫn còn |
| Chọn file → `demo/CAPDOI/ac.cpp` | Nội dung file vào editor |
| Nộp (nút **Nộp bài** hoặc Ctrl+Enter) | Các chấm test lần lượt chuyển màu; kết thúc **Chấp nhận**, điểm tối đa |
| Nộp ngay lần nữa khi bài trước đang chấm | "Bài trước của bạn vẫn đang chấm" |
| Nộp `tle.cpp` | Subtask nhỏ xanh, subtask lớn **Quá thời gian**, các test sau bị bỏ qua, điểm một phần |
| Nộp `wa.cpp` | **Sai kết quả** ở test ví dụ |
| Nộp `ce.cpp` | **Lỗi biên dịch** |
| Nộp `ac.py` (Python 3) | Xem kết quả ghi trong phần "Kết quả mong đợi" cuối file |
| Đăng xuất, mở lại bài | Editor chỉ đọc, nút "Đăng nhập để nộp" |

## 3. Trang bài nộp

| Bước | Mong đợi |
|---|---|
| Bấm **Xem chi tiết** của bài `wa.cpp` | Sơ đồ test, bảng từng test (thời gian, bộ nhớ), dưới test ví dụ sai có Input / Kết quả đúng / Output của bạn và dòng khác nhau đầu tiên |
| Bài `tle.cpp` | Các test bị bỏ qua gom thành một dòng "Test a–b được bỏ qua…" |
| Bài `ce.cpp` | Khung nhật ký biên dịch |
| Học sinh khác (`hs2`) mở link bài nộp của `hs1` | Thấy kết quả nhưng **không** thấy code, nhật ký biên dịch hay output |
| Giáo viên mở cùng link | Thấy cả code |
| **Bài nộp** → "Của tôi" / "Tất cả" | Lọc đúng; phân trang khi > 50 bài |
| **Bảng xếp hạng** | Xếp theo số bài giải, dòng của bạn có nhãn BẠN |
| Bấm tên người dùng | Trang cá nhân: danh sách bài đã giải |

## 4. Quản trị (tài khoản giáo viên)

| Bước | Mong đợi |
|---|---|
| Học sinh mở `/admin` | Trang 403 |
| **Quản trị** | Trang tổng quan + các tab Bài tập · Contest · Người dùng · Bài nộp |
| **Bài tập → Bài tập mới**, mã `ab` | Lỗi mã bài, các ô giữ nguyên |
| Tạo bài mã `TEST1` | Có **một** ô đề bài; nút **Xem trước** hiện đề đã định dạng (thử `## Tiêu đề`, ```` ``` ```` khối code, `$a_i$`) |
| Tải zip test có thư mục `sub2/` rỗng (như `tests_subtasks-v2.zip`) | Nhóm hiện "Subtask 1", "Subtask 3" và cảnh báo `sub2` trống |
| Zip số test bắt đầu từ 0 hoặc nhảy số | Vẫn nhận, test được đánh lại 1..n |
| Zip dùng `1.inp` / `1.out` | Nhận như `1.in` / `1.out` |
| Zip **không** chia subtask: các cặp test để ngay ở gốc (có thể kèm `sample/`) | Một nhóm "Các test · tính điểm từng test", điểm mặc định 100 |
| Zip kiểu Themis: `Test01/BAI.INP` + `Test01/BAI.OUT`, `Test02/…` (hoặc `test01/01.inp`…) | Nhận hết, một nhóm "Các test", số test = số thư mục |
| Nộp bài sai vài test ở bài chấm từng test | Mọi test đều chạy (không có test bị bỏ qua); điểm = điểm tổng × số test đúng / tổng số test (ví dụ 2/3 → 66.67); đề bài ghi mục "Cách tính điểm" |
| Zip vừa có test ở gốc vừa có thư mục `sub1/` | Báo lỗi không được trộn hai cách |
| Zip có `Test01/A.INP` nhưng thiếu `Test01/A.OUT` | Báo lỗi nêu tên file thiếu |
| Zip hỏng / file không phải zip | Báo lỗi, test cũ giữ nguyên |
| Đặt điểm từng subtask, lưu | Tổng điểm cập nhật; bài nộp cũ được tính điểm lại |
| Tải ảnh `.png` | Hiện đoạn markdown để dán vào đề |
| Tick **Công khai** | Học sinh thấy bài trong danh sách |
| **Bài nộp**: lọc theo bài / người / contest / kết quả | Lọc đúng |
| **Chấm lại** một bài, **Xoá** một bài, **Bỏ khỏi contest** | Có hộp xác nhận; bài được chấm lại / biến mất / không còn tính trên bảng điểm |
| **Chấm lại tất cả theo bộ lọc** | Xác nhận kèm số bài; bài mới của học sinh vẫn được chấm trước |
| **Người dùng**: tìm `hs1`, đặt lại mật khẩu | `hs1` đăng nhập bằng mật khẩu mới |

## 5. Contest

1. **Quản trị → Contest → Contest mới**: tên, ICPC, bắt đầu sau 2 phút, thời lượng 30 phút, mã mời `abc`. Ở ô chọn bài, gõ `cap` → gợi ý CAPDOI → Enter; thêm một bài nữa, dùng ↑/↓ đổi thứ tự.

| Bước | Mong đợi |
|---|---|
| Chọn bài chưa có điểm (tổng 0) | Báo lỗi nêu mã bài |
| Học sinh mở **Contest** | Contest ở mục "Sắp diễn ra", không lộ tên bài |
| Tham gia với mã sai | "Mã mời không đúng" |
| Tham gia với `abc` | Vào được, thấy đồng hồ "Bắt đầu sau …" |
| Đến giờ | Trang tự tải lại, đồng hồ "Còn lại hh:mm:ss", thanh bài A, B |
| Nộp sai rồi nộp đúng bài A | Thanh contest đổi trạng thái; bảng điểm: ô đã giải (xanh đậm nếu giải đầu tiên), số lần sai, phút; dòng của bạn có nhãn BẠN |
| Học sinh khác xem bài nộp contest của bạn | Không thấy cho tới khi contest kết thúc |
| Bảng điểm khi chưa ai nộp | "Chưa có ai nộp bài" |
| Làm lại với contest **IOI** | Ô hiện điểm cao nhất, điểm một phần màu vàng |
| Sau giờ kết thúc | "Đã kết thúc"; nộp bài lúc này là luyện tập (không vào bảng điểm) |

## 6. Các trường hợp xấu

| Bước | Mong đợi |
|---|---|
| Tắt Docker Desktop, nộp bài | Mọi bài nộp lúc đó nhận "Lỗi hệ thống"; bật Docker, vào Quản trị → Bài nộp, lọc Kết quả = Lỗi hệ thống, **Chấm lại tất cả theo bộ lọc** → kết quả đúng |
| Tắt server (Ctrl+C) khi đang chấm, chạy lại | Bài đang chấm được chấm lại từ đầu |
| Nộp code > 64 KB | Báo lỗi kích thước |
| Code in ra nội dung `/secret/tests/...` | Không bao giờ được Chấp nhận |
| Đề bài chứa `<script>alert(1)</script>` | Hiện nguyên văn, không chạy |

## Kết quả mong đợi của lời giải demo

Đề CAPDOI: đếm số cặp $i < j$ có $a_i + a_j \le k$. Giới hạn 1 giây, 256 MB. Test: Ví dụ (2 test, 0 điểm), Subtask 1 (6 test, 40 điểm), Subtask 2 (12 test, 60 điểm).

| File trong `demo/CAPDOI/` | Ngôn ngữ | Kết quả | Điểm |
|---|---|---|---|
| `ac.cpp` | C++17 | Chấp nhận | 100 |
| `ac.py` | Python 3 | Chấp nhận | 100 |
| `tle.cpp` | C++17 | Quá thời gian (ở Subtask 2, các test sau bị bỏ qua) | 40 |
| `wa.cpp` | C++17 | Sai kết quả (test ví dụ 1) | 0 |
| `ce.cpp` | C++17 | Lỗi biên dịch | 0 |

Lần chấm đầu tiên sau khi bật Docker có thể chậm hơn (vài giây) vì Docker khởi động container lần đầu.
