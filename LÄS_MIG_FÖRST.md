# PEAKFALL – kom igång

Det här är ditt spel. Claude bygger det åt dig, och du testar på iPhonen och säger vad du tycker.

## Så spelar du (bara iPhone)
1. Öppna **https://hharald1.github.io/peakfall/** i **Safari** på iPhonen.
2. Vrid telefonen till **liggande läge** och tryck för att droppa in.
3. Säg till Claude vad du tyckte, t.ex. *"svängarna känns tröga och hoppen är för låga"*.
4. Claude ändrar spelet. När ändringen är klar och allt är grönt läggs den in i `main` – efter en minut eller två kan du **ladda om sidan** och spela den nya versionen.

## En gång, första gången: slå på GitHub Pages
1. Öppna **github.com/Hharald1/peakfall** i Safari och logga in.
2. Tryck på **Settings** (kugghjulet; på mobilen kan du behöva scrolla menyn åt sidan).
3. Tryck på **Pages** i menyn till vänster.
4. Under **Build and deployment** → **Source**: välj **GitHub Actions**.
5. Klart! Nästa gång något läggs in i `main` publiceras spelet på länken ovan.

## Bra att veta
- **Justera känslan själv:** tryck med tre fingrar i spelet för att öppna reglagen. Tryck på **Copy settings** och klistra in texten till Claude, så sparas dina värden.
- **Syns inte ändringen?** Vänta en minut och ladda om sidan. Hjälper det inte: stäng fliken och öppna länken igen.
- **Hur långt har vi kommit?** Fråga Claude om status. Planen finns i `docs/ROADMAP.md`.

## Vägen till din iPhone
1. **Nu:** spela via länken ovan i Safari (gratis).
2. **Efter milstolpe M5:** spelet blir en app på hemskärmen, helt gratis (Safari → Dela → Lägg till på hemskärmen).
3. **Riktig app i App Store/TestFlight (M9):** kräver Apples utvecklarprogram (99 USD/år) och en molntjänst som bygger appen eftersom du inte har en Mac. Claude guidar dig när det är dags.

## Senare: på Windows-datorn
När du vill jobba från datorn igen fungerar de gamla kommandona i Claude Code:

1. Öppna Claude Code i mappen `peakfall` (svara ja om den frågar om du litar på mappen).
2. `/nasta` bygger nästa del · `/spela` startar spelet och ger länkar till datorn och iPhonen (samma wifi) · `/feedback ...` gör om det du tycker till ändringar · `/iphone` lägger upp spelet som app · `/status` visar var ni är.
3. **Windows-brandväggen** kan fråga om Node.js får använda nätverket första gången. Klicka **Tillåt**, annars når iPhonen inte spelet.

## Filerna
- `CLAUDE.md` – regler och teknik för Claude (läses automatiskt)
- `docs/GAME_DESIGN.md` – hela visionen för spelet
- `docs/ROADMAP.md` – byggordningen, milstolpe för milstolpe
- `docs/IPHONE.md` – vägen till din iPhone
- `.claude/` – kommandona och inställningarna
- `.github/workflows/pages.yml` – bygger och publicerar spelet automatiskt
