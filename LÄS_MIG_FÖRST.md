# PEAKFALL – kom igång på 5 minuter

Det här är startpaketet för ditt spel. Claude Code bygger spelet åt dig, och du testar och säger vad du tycker.

## Du behöver
- Din Windows-dator med Claude Code
- Din iPhone, på samma wifi som datorn

## Så här gör du
1. **Packa upp** zip-filen till en egen mapp, t.ex. `Dokument\peakfall`.
2. **Öppna Claude Code i mappen `peakfall`.** Välj just den mappen som projekt. Om den frågar om du litar på mappen: svara ja.
3. Skriv **`/nasta`** och tryck Enter. Claude Code installerar det som behövs och bygger första delen av spelet. Det kan ta en stund.
4. Skriv **`/spela`**. Du får en länk till datorn och en till iPhonen (öppna den i Safari). Vrid telefonen till liggande läge.
5. Spela! Skriv sedan **`/feedback`** och vad du tyckte, t.ex. `/feedback svängarna känns tröga och hoppen är för låga`.
6. Kör samma varv igen: `/nasta` → `/spela` → `/feedback`.

## Alla kommandon
| Skriv | Det här händer |
|---|---|
| `/nasta` | Claude Code bygger nästa del av spelet |
| `/spela` | Spelet startar och du får länkarna till datorn och iPhonen |
| `/feedback ...` | Det du tycker blir ändringar i spelet |
| `/iphone` | Spelet läggs upp så att du kan installera det som app på iPhonen |
| `/status` | Visar hur långt ni har kommit och vad som är nästa steg |

## Bra att veta
- **Om Claude Code frågar om lov** att köra något: säg ja. Vanliga kommandon (npm och git) är redan godkända i paketet.
- **Windows-brandväggen** kan fråga om Node.js får använda nätverket första gången. Klicka **Tillåt**, annars når iPhonen inte spelet.
- **Syns inte `/nasta`** när du skriver `/`? Då har du nog öppnat fel mapp. Annars kan du klistra in texten från `START_PROMPT.txt`.
- **Justera känslan själv:** tryck med tre fingrar i spelet för att öppna reglagen. Tryck på **Copy settings** och klistra in i `/feedback`, så sparas dina värden.
- **Ny dag, ny session?** Skriv bara `/status`, så vet Claude Code var ni är.

## Vägen till din iPhone
1. **Direkt:** spela via länken från `/spela` (gratis, samma wifi).
2. **Efter milstolpe M5:** spelet blir en app på hemskärmen, helt gratis. Skriv `/iphone`.
3. **Riktig app i App Store/TestFlight (M9):** kräver Apples utvecklarprogram (99 USD/år) och en molntjänst som bygger appen åt dig eftersom du inte har en Mac. Claude Code guidar dig när det är dags.

## Filerna i paketet
- `CLAUDE.md` – regler och teknik för Claude Code (läses automatiskt)
- `docs/GAME_DESIGN.md` – hela visionen för spelet
- `docs/ROADMAP.md` – byggordningen, milstolpe för milstolpe
- `docs/IPHONE.md` – vägen till din iPhone
- `.claude/` – kommandona och inställningarna
