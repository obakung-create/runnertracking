# Runner Tracking

เว็บติดตามผลการวิ่งของนักกีฬาจาก Strava

- **หน้าลงทะเบียน** (`/`) นักกีฬากรอกลิงก์ Strava กับชื่อเล่น แล้วกดอนุญาตใน Strava หนึ่งครั้ง
- **หน้าผลการวิ่ง** (`/dashboard.html`) ใส่รหัสของกลุ่ม แล้วดูทีละคนหรือเปรียบเทียบพร้อมกันได้ถึง 8 คน เลือกช่วง 7 วัน, 30 วัน, 3/6/12 เดือนล่าสุด, เดือนปฏิทิน หรือปีปฏิทิน มีกราฟแนวโน้ม RE
- **หน้า 2027 Leader Board** (`/leaderboard.html`) อันดับระยะสะสมปี 2027 มีปุ่ม Save photo ส่งออกเป็นภาพ 1080×1350
- `/dashboard.html?demo` หน้าตัวอย่างด้วยข้อมูลสมมติ ไม่ต้องใช้รหัส

## ติดตั้ง

ต้องใช้ Netlify เพราะ GitHub Pages รันส่วนที่เก็บกุญแจลับของ Strava ไม่ได้

1. **Netlify** → Add new project → Import from GitHub → เลือก repo นี้ ค่าอื่นไม่ต้องแก้ จะได้ที่อยู่เว็บ เช่น `xxx.netlify.app`
2. **Strava** → <https://www.strava.com/settings/api> สร้างแอป (บัญชีเจ้าของต้องเป็นสมาชิก Strava แบบเสียเงิน)
   - Authorization Callback Domain ใส่ที่อยู่เว็บจากข้อ 1 โดยไม่มี `https://`
   - แอปใหม่เริ่มที่นักกีฬา 1 คน กดเพิ่มเป็น 10 คนได้เองในหน้าเดียวกัน
3. **Netlify** → Project configuration → Environment variables ใส่ 3 ค่า แล้วสั่ง deploy ใหม่
   - `STRAVA_CLIENT_ID`
   - `STRAVA_CLIENT_SECRET`
   - `VIEW_PASSCODE` รหัสเข้าดู ตั้งเองอย่างน้อย 8 ตัวอักษร

ห้ามใส่ค่าเหล่านี้ลงใน repo เพราะ repo เป็นสาธารณะ

## ข้อมูลและสิทธิ์

- ขอสิทธิ์ `activity:read` จึงไม่เห็นกิจกรรมที่ตั้งเป็น "เฉพาะคุณ"
- ผลวิ่งถูกพักไว้ไม่เกิน 6 วันแล้วลบ และอ่านใหม่จาก Strava เมื่อเปิดดู
- ถ้านักกีฬายกเลิกสิทธิ์ใน Strava ระบบจะลบ token และผลวิ่งของคนนั้นภายในหนึ่งวัน
- นับเฉพาะ Run, Trail Run และ Virtual Run; pace คิดจาก moving time; HR เฉลี่ยถ่วงด้วยเวลาวิ่ง
- RE (Running Efficiency) = ความเร็ว (m/s) ÷ HR เฉลี่ย × 1000 ค่ารวมคิดจากทุกครั้งที่มี HR และยาวอย่างน้อย 100 เมตร
- **ข้อกำหนดของ Strava:** มีข้อจำกัดเรื่องการแสดงข้อมูลของคนหนึ่งให้อีกคนเห็น ควรยืนยันกับ Strava ก่อนใช้จริงเป็นกลุ่ม ดู [API Policy](https://www.strava.com/legal/api_policy) ข้อ 6.1
- Strava จะย้ายที่อยู่ API ในปี 2027 ตั้ง `STRAVA_API_BASE` ใน Netlify ได้โดยไม่ต้องแก้โค้ด

## พัฒนา

```
npm install
npm test
npm run demo   # http://localhost:8888 จำลอง Strava รหัสเข้าดู demo-pass
```
