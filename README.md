# Our Memories 💕 — web app

Web app lưu kỷ niệm của hai người, dùng chung trên Android (Chrome) và iPhone (Safari).
Làm bằng Expo + React Native Web + TypeScript, dữ liệu lưu trên **Supabase**, deploy lên **Vercel**.

---

## 1. Chạy thử trên máy (Windows)

Cần **Node.js LTS** (https://nodejs.org). Mở thư mục này bằng WebStorm, mở Terminal:

```bash
npm install
npx expo start --web
```

Trình duyệt mở `http://localhost:8081`. Chưa cấu hình Supabase thì app chạy ở **chế độ demo**:
dữ liệu mẫu, chỉ lưu trên trình duyệt này (ảnh trong chế độ demo mất khi tải lại trang).

Xem như trên điện thoại: nhấn **F12 → Ctrl + Shift + M** trong Chrome.

---

## 2. Tạo database Supabase (miễn phí, ~10 phút)

1. Vào https://supabase.com → **Start your project** → tạo project mới (Region: **Singapore** cho nhanh).
2. **SQL Editor → New query** → dán toàn bộ file `supabase/schema.sql` → **Run**.
   Sau đó chạy lần lượt từng file trong `supabase/migrations/` (`002_…`, `003_…`, `004_…`) theo thứ tự số. Chạy lại nhiều lần cũng không sao.
   (Tạo bảng `chapters`, `memories`, kho ảnh `photos` riêng tư và phân quyền chỉ cho hai bạn.)
3. **Authentication → Users → Add user → Create new user**: tạo **2 tài khoản** (email + mật khẩu)
   cho bạn và người yêu. Bật "Auto Confirm User".
4. Quay lại **SQL Editor**, chạy dòng này để cho hai tài khoản vào app:

   ```sql
   insert into public.members (user_id) select id from auth.users on conflict do nothing;
   ```

5. **Authentication → Sign In / Providers**: tắt **Allow new users to sign up** để người lạ không tự đăng ký được.
6. **Project Settings → API Keys**: copy **Project URL** và **Publishable key** (hoặc `anon` key).
7. Trong thư mục project, copy `.env.example` thành `.env` rồi điền:

   ```
   EXPO_PUBLIC_SUPABASE_URL=https://xxxx.supabase.co
   EXPO_PUBLIC_SUPABASE_KEY=sb_publishable_xxx
   ```

8. Chạy lại `npx expo start --web` → màn hình đăng nhập hiện ra → đăng nhập bằng tài khoản vừa tạo.

> Lưu ý gói miễn phí: project bị **tạm dừng nếu 1 tuần không ai dùng** (vào dashboard bấm Restore là chạy lại),
> và có **1 GB cho ảnh** — app tự nén ảnh xuống ~200–400 KB/ảnh nên đủ cho vài nghìn ảnh.

---

## 3. Đưa lên mạng bằng Vercel (miễn phí)

1. Đẩy project lên **GitHub** (WebStorm: *Git → GitHub → Share Project on GitHub*). File `.env` **không** bị đẩy lên — đúng như mong muốn.
2. Vào https://vercel.com → đăng nhập bằng GitHub → **Add New → Project** → chọn repo.
3. Mục **Environment Variables**: thêm `EXPO_PUBLIC_SUPABASE_URL` và `EXPO_PUBLIC_SUPABASE_KEY` (giá trị như trong `.env`).
4. Bấm **Deploy**. Cấu hình build đã có sẵn trong `vercel.json`. Xong sẽ có link dạng `https://our-memories-xxx.vercel.app`.
5. Mỗi lần bạn push code mới lên GitHub, Vercel tự cập nhật web.

---

## 4. Cài lên điện thoại như app

- **Android (Chrome):** mở link → menu ⋮ → **Thêm vào màn hình chính / Cài đặt ứng dụng**.
- **iPhone (Safari):** mở link → nút **Chia sẻ** → **Thêm vào Màn hình chính**.

App mở toàn màn hình với icon trái tim, đăng nhập một lần là nhớ. Khi một người thêm kỷ niệm, máy kia tự cập nhật.

---

## 5. Tự động hoá trên GitHub (Actions)

Thư mục `.github/workflows/` có 3 việc chạy tự động:

| File | Chạy khi nào | Làm gì |
|---|---|---|
| `ci.yml` | Mỗi PR và mỗi lần push lên `main` | Kiểm tra TypeScript, lint, build web |
| `keep-alive.yml` | 2 ngày một lần | Gọi Supabase để project miễn phí không bị tạm dừng |
| `backup.yml` | Chủ nhật hằng tuần | Sao lưu database + toàn bộ ảnh thành file `.7z` có mật khẩu, giữ 90 ngày |

### Cài secrets (làm 1 lần)
GitHub repo → **Settings → Secrets and variables → Actions → New repository secret**:

| Tên | Lấy ở đâu |
|---|---|
| `SUPABASE_URL` | Supabase → Project Settings → API → Project URL |
| `SUPABASE_ANON_KEY` | Cùng trang, key **anon / publishable** |
| `SUPABASE_SERVICE_ROLE_KEY` | Cùng trang, key **service_role / secret** (chỉ để ở GitHub secrets, không bao giờ đưa vào app) |
| `SUPABASE_DB_URL` | Supabase → nút **Connect** → **Session pooler** → URI, thay `[YOUR-PASSWORD]` bằng mật khẩu database |
| `BACKUP_PASSWORD` | Tự đặt một mật khẩu dài; dùng để giải nén file backup |

Chạy thử ngay: tab **Actions** → chọn workflow → **Run workflow**.

### Lấy và khôi phục bản sao lưu
- Tải: **Actions → Weekly backup →** lần chạy mới nhất → mục **Artifacts** → giải nén `.7z` bằng 7-Zip với `BACKUP_PASSWORD`.
- Bên trong: `database.sql` (bảng dữ liệu), `users.sql` (tài khoản), `photos/` (ảnh gốc).
- Khôi phục vào project Supabase mới: `psql "<DB_URL>" -f users.sql` rồi `psql "<DB_URL>" -f database.sql` (đã gồm cả bảng, quyền RLS và dữ liệu); tạo bucket `photos`, tải ảnh lên lại với cùng đường dẫn, rồi bấm **Optimize photos** trong tab Us để tạo lại ảnh thu nhỏ.

> Repo public: GitHub có thể tự tắt workflow theo lịch nếu repo không có commit nào trong 60 ngày — khi nhận email báo, vào Actions bấm **Enable workflow**.

## 6. Hiệu ứng, giao diện tối, sticker & GIF

- **Giao diện**: tab **Us → Appearance** chọn *Auto / Light / Dark* và màu chủ đạo (Rose, Lavender, Ocean, Sage, Sunset). Lựa chọn được lưu riêng trên từng máy; đổi xong app tự tải lại. Trên app iOS/Android bản build, app tự theo chế độ sáng/tối của điện thoại.
- **Sticker động** trong ghi chú (nút 😊 cạnh ô viết ghi chú) và trong ảnh kỷ niệm/nhật ký (ô **GIF / sticker**). Sticker dùng [Noto Animated Emoji](https://googlefonts.github.io/noto-emoji-animation/) của Google (giấy phép CC BY 4.0), không cần cài gì thêm.
- **Ảnh GIF từ máy** được giữ nguyên chuyển động khi tải lên (tối đa 8 MB; lớn hơn sẽ thành ảnh tĩnh).
- **Tìm GIF (GIPHY)** — tuỳ chọn:
  1. Vào https://developers.giphy.com → **Create an App** → chọn **API** → copy **API Key**.
  2. Thêm vào `.env` và vào **Vercel → Settings → Environment Variables**:
     ```
     EXPO_PUBLIC_GIPHY_API_KEY=xxxx
     ```
  3. Deploy lại. Không có key thì tab GIF chỉ hiện hướng dẫn, sticker vẫn dùng bình thường.

## 7. Snap (giống Locket) và thông báo đẩy

**Snap**: ở trang chủ bấm **Snap now**, chụp ảnh, gõ vài chữ rồi gửi. Snap mới nhất của người kia hiện ngay trên trang chủ của bạn; bấm **See all** để xem lại tất cả.

**Thông báo** sẽ báo khi người kia gửi snap, viết nhật ký, thêm kỷ niệm hoặc giai đoạn, thêm điều ước, đồ cần mua hay tiền tiết kiệm, để lại ghi chú hoặc thả tim. Khi người kia **sửa** (kỷ niệm, giai đoạn, nhật ký, điều ước, đánh dấu xong điều ước hay món đồ, đổi tên/ảnh đại diện) hoặc **xoá** (snap, kỷ niệm, giai đoạn, nhật ký, điều ước) bạn cũng nhận được thông báo. Sửa cùng một thứ nhiều lần thì thông báo mới thay cho cái cũ, không bị dồn. Ngoài ra, 8 giờ sáng (giờ Việt Nam) app nhắc trước ngày kỷ niệm 1 tuần và 1 ngày, chúc mừng đúng ngày, báo mỗi 100 ngày và mỗi tháng.

Cài đặt (làm 1 lần):

1. **Database**: trong Supabase → SQL Editor, chạy file `supabase/migrations/005_snaps_push.sql`, rồi chạy tiếp `supabase/migrations/006_push_on_changes.sql` (thông báo khi sửa/xoá).
2. **Tạo cặp khoá VAPID**: trong thư mục project chạy
   ```
   npx web-push generate-vapid-keys
   ```
   Lệnh in ra *Public Key* và *Private Key*.
3. **Vercel → Settings → Environment Variables** (chọn Production và Preview), thêm:

   | Key | Giá trị |
   |---|---|
   | `EXPO_PUBLIC_VAPID_PUBLIC_KEY` | Public Key ở bước 2 |
   | `VAPID_PRIVATE_KEY` | Private Key ở bước 2 (**bí mật**) |
   | `VAPID_SUBJECT` | `mailto:` + email của bạn, ví dụ `mailto:ban@gmail.com` |
   | `SUPABASE_SERVICE_ROLE_KEY` | Supabase → Project Settings → API Keys → **service_role / secret** (**bí mật**) |
   | `PUSH_WEBHOOK_SECRET` | Một chuỗi ngẫu nhiên dài, tự đặt |
   | `CRON_SECRET` | Một chuỗi ngẫu nhiên dài khác |
   | `COUPLE_START_DATE` | Ngày bắt đầu yêu, dạng `2022-05-04` (giống `src/config.ts`) |

   Tạo chuỗi ngẫu nhiên trong PowerShell: `[guid]::NewGuid().ToString('N') + [guid]::NewGuid().ToString('N')`.
   Thêm xong thì vào **Deployments → ⋯ → Redeploy**.
4. **Cho database biết gửi thông báo tới đâu**: trong Supabase → SQL Editor chạy (thay tên miền và secret của bạn):
   ```sql
   insert into private.push_settings (url, secret)
   values ('https://TEN-MIEN-CUA-BAN.vercel.app/api/push', 'GIA-TRI-PUSH_WEBHOOK_SECRET')
   on conflict (id) do update set url = excluded.url, secret = excluded.secret;
   ```
5. **Bật trên từng điện thoại**: mở app → tab **Us** → **Notifications** → **Turn on notifications** → bấm **Send a test**.
   - **iPhone** (iOS 16.4 trở lên): phải mở bằng Safari → **Chia sẻ → Thêm vào MH chính**, rồi mở app từ màn hình chính mới bật được.
   - **Android**: Chrome bật được ngay, cài app vào màn hình chính thì ổn định hơn.

> Thông báo chỉ có trên bản web đã deploy (không có khi chạy `npx expo start`). Bản app iOS/Android build bằng EAS cần cách khác (expo-notifications).

## Cấu trúc

```
src/
  config.ts             ⭐ tên hai bạn, ngày bắt đầu yêu, chữ cái avatar
  app/                  mỗi file là một màn hình (Expo Router)
    (tabs)/home.tsx     Trang chủ: số ngày bên nhau, kỷ niệm gần đây
    (tabs)/journey.tsx  Timeline các giai đoạn (+ tạo giai đoạn mới)
    (tabs)/diary.tsx    Nhật ký mỗi ngày của hai người
    (tabs)/bucket.tsx   Danh sách việc muốn làm cùng nhau (Wishes)
    wish/[id].tsx       Chi tiết một điều ước: tiết kiệm, đồ cần mua, ghi chú
    search.tsx          Tìm kiếm + "ngày này qua các năm"
    (tabs)/us.tsx       Ảnh đại diện, tên, thống kê, đăng xuất (mở từ avatar ở Trang chủ)
    chapter/[id].tsx    Chi tiết giai đoạn
    memory/[id].tsx     Chi tiết kỷ niệm (vuốt ảnh, xoá)
    new-memory.tsx      Thêm kỷ niệm + chọn ảnh từ thư viện
    new-chapter.tsx     Thêm giai đoạn
    snap.tsx, snaps.tsx Chụp snap + caption, xem tất cả snap
  components/           UI dùng chung, màn hình đăng nhập, ô chọn ngày
  data/store.tsx        dữ liệu: Supabase (cloud) hoặc trình duyệt (demo)
  lib/supabase.ts       kết nối Supabase, link ảnh riêng tư
  lib/photos.ts         chọn ảnh, nén, upload
api/                    hàm server trên Vercel: gửi thông báo (push.js), nhắc hằng ngày (daily.js)
supabase/schema.sql     bảng + bảo mật + kho ảnh
supabase/migrations/    các bản cập nhật database (chạy theo thứ tự số)
public/                 manifest, icon để "Thêm vào màn hình chính"
```

## Ý tưởng làm tiếp

- Sửa kỷ niệm / giai đoạn đã tạo.
- Nhắc ngày kỷ niệm qua email (Supabase Edge Functions + cron).
- Sau này muốn app thật trên App Store / Google Play: cùng code này, build bằng `eas build`.
