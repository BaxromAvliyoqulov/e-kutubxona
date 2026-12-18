# E-kutubxona

O‘zbek tilidagi maktab kutubxonasi piloti. Node 24, PostgreSQL (Vercel), SQLite (lokal).

## Ishga tushirish

- npm ci
- npm start → http://127.0.0.1:3101
- Lokal birinchi kirishda admin parolini belgilang. Demo umumiy, faqat sun’iy ma’lumot kiriting.
- npm test alohida xotiradagi bazada API hamda Playwright (Edge) sinovlarini bajaradi. Test muhiti uchun DATABASE_URL belgilanmasin.
- npm run build statik resurslarni public papkasiga chiqaradi.

## Ish tartibi

Admin maktab ochadi. Obuna muddati bo‘sh bo‘lsa doimiy. Maktab loginida Kartoteka → CSV orqali UTF-8 id,ism,sinf ustunlarini yuklang. ID barqaror bo‘lishi kerak. Takroriy import shu kartani yangilaydi. Xodim va O‘qituvchi ham guruh nomlari. Kitoblar bo‘limida nashr kodi va alohida nusxa kodini kiriting. Nashr kodi avval kiritilgan bo‘lsa nom va muallif taklif qilinadi. Berish va qaytarishda aynan nusxa kodi skanerlanadi.

Tarix uchun avval kartalar va kitoblarni yarating. CSV ustunlari id,key,code,start,due,end,condition. key karta ID, code inventar kodi. Sanalar YYYY-MM-DD. Holatlar Yaxshi, Eskirgan va Shikastlangan. Takroriy tarix ID butun importni bekor qiladi.

Toshkent sanasi bo‘yicha kechikkan yoki yo‘qolgan qarz yangi berishni to‘xtatadi. Topilgan nusxani qaytaring yoki izoh bilan hisobdan chiqaring. Hisobdan chiqarilgan kitob reytingga kirmaydi.

## Joylashtirish

Vercel Node 24 production uchun DATABASE_URL va ADMIN_HASH maxfiy qiymatlari kerak. ADMIN_HASH formati UUID:hex, scryptSync(password,uuid,32). Birinchi ishga tushishda admin yaratiladi. Mavjud admin uchun hashni yangilash alohida baza amali. Preview uchun alohida sinov bazasi kerak. Haqiqiy ma’lumotlarni demoga kiritmang.

## Sinov va saqlash
PostgreSQL maktab yozuvlari, rasmlar va amallarni alohida jadvallarda saqlaydi. Lokal SQLite va umumiy demo uchun 3.8 MB chegara mavjud. Serverli interfeys har 4 soniyada yangilanadi. Vercel bazasi sozlanmagan bo‘lsa, faqat bitta brauzer oynasida ishlaydigan demo yaratiladi. Kamera HTTPS yoki localhost talab qiladi. Elektron jurnal API va avtomatik to‘lov ulanmagan.

## Jurnal, kamera va obuna
Kartoteka → Import → XLSX. Birinchi varaq va sarlavha qatorini tanlang. Doimiy ID ustunini matn formatida saqlang. Guruhni ustundan yoki umumiy qiymat bilan kiriting. Bu fayl importi, bevosita API ulanmagan.
Admin muddatli maktab uchun kvitansiya belgisidan foydalanadi. Faqat bank orqali tasdiqlangan haqiqiy tushumni kiriting. Takroriy kvitansiya obunani ikki marta uzaytirmaydi. Karta rekvizitlarini kiritmang.
Mobil kamera ishlamasa suratdan skanerlash yoki nusxa kodini kiriting. WebKit test uchun Playwright WebKit o‘rnating va WEBKIT=1 bilan npm test bajaring.
Neon main snapshot alohida branchga finalize=false bilan tiklandi. Yozuvlar nazorat summasi solishtirildi. Haqiqiy favqulodda tiklashda avval yozishni to‘xtating, alohida branchda sonlar va tarixni tekshiring, sessiyalarni bekor qiling va faqat egasi tasdiqlagandan keyin asosiy bazani almashtiring.

## Kunlik nusxa
Vercel Production cron /api/backup har kuni 22:00 UTC (Toshkent 03:00). CRON_SECRET talab qilinadi. library_backup.runs va entries oxirgi 7 muvaffaqiyatli kunni saqlaydi. Nusxa ayni PostgreSQL bazasida. Tashqi avariya zaxirasi uchun alohida ombor kerak. Sessiyalar va tezlik cheklovlari olinmaydi.
Tiklashni faqat ajratilgan test branchida bajaring. Kerakli day va kind uchun jsonb_populate_record(NULL::public.school,payload) kabi qatorlarni avval school, keyin payment, library_record, library_photo, library_event tartibida mos sxemaga yuklang. library_record.seq ketma-ketligini eng katta qiymatga moslang. Asosiy bazani almashtirishdan avval kartalar va qarzlar sonini solishtiring.

## Neon butunlay yo‘qolganida

Production cron Vercel Private Blob e-kutubxona-backups omborida oxirgi 30 kunlik muvaffaqiyatli nusxani saqlaydi. Nusxa AES-256-GCM bilan himoyalangan, har bir nusxa kaliti RSA-OAEP SHA-256 bilan o‘ralgan. Maxfiy PEM kalitni repodan va serverdan tashqarida saqlang.

1. Vercel Storage ichida library/v1/YYYY-MM-DD.ekb faylini tanlang. Mahalliy nusxani yuklang yoki faqat tiklash jarayoniga BLOB_READ_WRITE_TOKEN bering va buyruqda fayl o‘rniga ombordagi yo‘lini kiriting.
2. Node 24 va npm ci bilan RESTORE_DATABASE_URL belgilanmagan holda node restore.mjs YYYY-MM-DD.ekb /secure/e-kutubxona-recovery.pem ni bajaring. Bu izolyatsiyalangan vaqtinchalik PGlite sinovi.
3. Yangi bo‘sh PostgreSQL bazasini yarating. RESTORE_DATABASE_URL ni uning xavfsiz ulanish satriga sozlang va buyruqni takrorlang. Mavjud public jadvallar bo‘lsa tiklash rad etiladi. Qator sonlarini tekshiring.
4. Vercel Production DATABASE_URL ni tiklangan bazaga almashtirib qayta deploy qiling. Server sessiyalarni yangidan yaratadi. Admin, maktab, kitob berish, qaytarish va yangi zaxira ishini tekshiring. Tiklash muhitidan maxfiy o‘zgaruvchilarni olib tashlang.

## Telegram holati
Kunlik cron nusxa tekshirilgach TELEGRAM_BOT_TOKEN va TELEGRAM_ADMIN_ID (faqat Production Sensitive) orqali status yuboradi. 500 zaxiralash xatosini, 502 nusxa saqlanib xabar tasdiqlanmaganini bildiradi. Xatolarni id orqali solishtiring. Admin sessiyasida checkBackup amali shu jarayonni qo‘lda tekshiradi. Funksiya umuman ishga tushmasa yoki majburan to‘xtatilsa ichki xabar yuborilmaydi.

## Rejali zaxira nazorati
Faqat /api/backup chaqiruvi backup_heartbeat jadvaliga boshlanish va yakunni yozadi. /api/backup-health shaxsiy ma’lumotsiz vaqt va natijani qaytaradi. 04:12 Toshkent vaqtida alohida muhitda node watchdog.mjs ishlaydi. --dry-run Telegram xabarini yubormay tekshiradi. Tasdiqlangan xato uchun takroriy ogohlantirish yuborilmaydi. Oddiy status botning shu loyihaga tegishli 296-xabarini yangilaydi.
