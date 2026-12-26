# מנג׳ר כדורמים

משחק ניהול כדורמים בעברית לטלפון, במצב רוחב בלבד. אפשר להתקין אותו כאפליקציה (PWA) ולשחק בלי אינטרנט. האפיון וההחלטות: [SPEC.md](SPEC.md).

## פקודות

- `npm run dev` הרצה מקומית. להרצה מהטלפון באותה רשת: `npm run dev -- --host`
- `npm test` בדיקות: חוקי המשחק ופנדלים, לוח, גביעים, העברות, אימונים, כספים, מעבר עונה, שמירות, היטל הבריכה, סמלים, פורטרטים, סאונד ו-manifest
- `npm run lint` בדיקת קוד
- `npm run build` בנייה לתיקיית `dist`
- `node tests/calibrate.js equal defense:zone` כיול איזון המנוע (רשימת התרחישים בראש הקובץ)

## העלאה ל-GitHub Pages

כל push ל-`master` בונה את הפרויקט ומפרסם את `dist` אוטומטית (`.github/workflows/deploy.yml`). בהגדרות ה-repo, תחת Pages, המקור צריך להיות GitHub Actions. כל הנתיבים יחסיים, ולכן המשחק עובד גם תחת תת-תיקייה. ה-Service Worker פועל רק ב-build (לא ב-`npm run dev`), ודורש HTTPS או localhost.
