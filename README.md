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

## Pilot chegaralari

Maktab holati versiyalangan JSON satrida saqlanadi. Hajm chegarasi 3.8 MB, jumladan rasmlar. Katta maktablar uchun jadvallarni ajratish, rasm ombori, sahifalash, audit, markazlashgan kirish cheklovi va zaxiradan tiklash sinovi kerak. Ochiq sahifa 4 soniyada yangilanadi, tahrir oynasi ochiqligida yangilanish kutadi. Kamera HTTPS yoki localhost talab qiladi. Elektron jurnal API va avtomatik to‘lov ulanmagan.
