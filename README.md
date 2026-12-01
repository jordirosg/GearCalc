# GearCalc

Càlcul i visualització d'engranatges cilíndrics de dentat recte exterior amb perfil d'evolvent,
segons **ISO 21771** i amb el perfil de referència de la cremallera **ISO 53:1998** (perfils A, B, C i D).
També hi ha el perfil **S (Stub)**, de dent rebaixada, que no és de la norma: com el C, amb les
alçades multiplicades per 0,8 (h_aP = 0,8 m, h_fP = 1 m, ρ_fP = 0,25 m; c_P = 0,2 m).

Aplicació web en HTML i JavaScript pur (mòduls ES), sense frameworks ni procés de compilació.
Pensada per a pantalla vertical de mòbil: el pinyó a dalt i la roda a baix.

**Prova-la:** https://jordirosg.github.io/GearCalc/

## Què fa

- **Càlcul de la parella pinyó/roda** a partir del nombre de dents (z₁, z₂), el mòdul (m) i la
  distància entre centres (a), amb el joc entre flancs indicat (per defecte 0,150 mm).
  - La distància entre centres fixa l'angle de pressió de funcionament α_w i la suma de
    desplaçaments x₁ + x₂.
  - La suma es reparteix amb un lliscador segons la relació de gruixos a la base s_b1 / s_b2
    (inicialment, la d'igual resistència a flexió). Botons per igualar la resistència a flexió (**Equi.Res.**), els gruixos a la
    base (s_b1 = s_b2) o els desplaçaments (x₁ = x₂). El lliscador és d'arrossegament relatiu: no salta on es
    toca i avança la meitat del que es mou el dit (`SENSIBILITAT_RELACIO` a `js/ui.js`).
  - **Equi.Res.** dona els x₁ i x₂ que igualen els coeficients de seguretat a flexió (S_F1 = S_F2):
    Y_F i Y_S segons la ISO 6336-3 (mètode B), i σ_Flim i factor de vida Y_N de cada roda segons el
    material i la vida de *Capacitat de càrrega*. Es calcula amb les dents tal com queden tallades (amb el joc).
    És el repartiment per defecte: s'aplica sol en obrir l'aplicació (si no hi ha equilibri,
    s_b1 / s_b2 = 1) i en canviar z₁, z₂, m, a, el joc, el perfil, σ_Flim, el tipus d'acer, n₁, les
    hores, l'ús de la marxa, la corba Y_N o el gruix mínim s_a (també amb *usa a₀* i *Aplica a Dades*). La resta de
    *Capacitat de càrrega* no hi influeix: en canviar-la es manté s_b1 / s_b2.
    Si l'equilibri queda fora de la **zona admissible** (sense soscavament i amb s_a ≥ mínim a les
    dues rodes), s'aplica el límit més proper i s'indica el motiu (`repartimentFlexio`). Si cap
    repartiment no ho compleix, l'equilibri no es limita i també s'indica. El lliscador es pot
    moure lliurement fora de la zona.
  - Escurçament de cap (k·m) perquè el joc de fons sigui sempre c_P.
  - **Joc entre flancs j_n** (camp *Joc* de Dades): l'eina s'apropa en tallar i la suma de
    desplaçaments baixa en j_n / (2 m sin α), repartida segons s_b1 / s_b2. Els diàmetres de cap
    surten dels desplaçaments de joc nul amb la mateixa s_b1 / s_b2. El dibuix gira la roda perquè toquin els flancs actius.
- **Perfil de la dent generat per tall**: la cremallera ISO 53 rodola sobre la peça en brut i el
  perfil és la traça que hi deixa l'eina (evolvent, acord de peu i soscavament inclosos).
- **Capacitat de càrrega** (bloc plegable; ISO 6336, mètode simplificat): amplades b₁ i b₂
  (b = min(b₁, b₂); sense b₂, b₂ = b₁), velocitat n₁, hores de vida, % d'ús de la marxa
  (N₁ = 60 n₁ h · % / 100, N₂ = N₁ z₁ / z₂),
  material de cada roda (típic o manual: σ_Hlim, σ_Flim, corbes de vida, E i ν), K_A, K_Hβ = K_Fβ,
  K_Hα = K_Fα, S_Hmin, S_Fmin i qualitat Q_v (AGMA, de 5 a 11). Les dades es desen al navegador.
  Els materials típics (`MATERIALS`, a `js/capacitat.js`) són orientatius: ISO 6336-5, qualitat MQ.
  Els valors per defecte de n₁ i de la vida són per a un canvi de marxes de motocicleta: 2000 rpm
  (motor a 6000 rpm i reducció primària de 3) i 1000 h (100 000 km a 100 km/h de mitjana).
  El material per defecte és el cementat (SCM415H) i K_A = 1,5. L'ús de la marxa és el 100 % mentre no se n'entri cap altre.
  Els camps, els títols i les taules del bloc tenen tooltips (`AJUDA_CAMPS`, `AJUDA_TITOLS` i `AJUDA_CAPCALERES` a `js/ui.js`).
  - **Flexió** (`capacitatFlexio`, ISO 6336-3, mètode B, sense Y_ε): σ_FP = σ_Flim · Y_ST · Y_N / S_Fmin
    i F_t = σ_FP · b · m / (Y_F · Y_S · K_A · K_v · K_Fβ · K_Fα) per a cada roda. Fins a 3·10⁶ cicles,
    Y_N depèn del tipus d'acer (també a Equi.Res.).
  - **Pitting** (`capacitatPitting`, ISO 6336-2): σ_HP = σ_Hlim · Z_N / S_Hmin i
    F_t = (σ_HP / (Z_H · Z_E · Z_ε · Z_B,D))² · d₁ · b · u / (u + 1) / (K_A · K_v · K_Hβ · K_Hα) per a
    cada roda, amb Z_B al pinyó i Z_D a la roda. Z_N depèn del tipus d'acer i a vida llarga val 1
    (només en condicions òptimes; si no, baixa fins a 0,85 a 10¹⁰ cicles).
  - **Resultat** (`capacitatParella`): K_v segons l'AGMA, taula de les tres limitacions (flexió del
    pinyó, flexió de la roda i pitting) amb la que mana, i F_t, T₁, T₂ i P admissibles. Si dues
    limitacions empaten (p. ex. les dues flexions amb Equi.Res.), es marquen totes dues. No n'hi ha
    si la parella té errors o si no es compleix 1 < ε_α < 2.
  - **Càlcul invers** (`coeficientsSeguretat`): S_F1, S_F2 i S_H amb un parell T₁ entrat.
  - Avisos propis si b / d₁ > 1,2, si b és fora de 8–15 mm (`AMPLADES`) o si la velocitat supera la de la corba de K_v.
- **Resultats** (amb explicació de cada fila): diàmetres d, d_b, d_w, d_a, d_f, de forma i d'inici
  de contacte; gruixos s, s_b, s_w, s_a; grau de recobriment ε_α; joc de fons al peu de cada roda
  (separació entre el seu fons i el cap de la conjugada); lliscament específic als extrems del contacte.
- **Dades fabricació** (bloc plegable): perfil, m, a, j_n; z, x i diàmetre exterior d_a de cada
  roda, i la **cota sobre k dents** W_k. S'escull la k que té les zones de tangència més llargues:
  el tram de flanc que recorren els plats quan el micròmetre bascula, tocant sempre l'evolvent
  (entre el diàmetre de forma i el cap) als dos costats.
- **Avisos**: soscavament, dent punxeguda, gruix al cap petit, interferència i recobriment baix.
- **Gràfics** (bloc plegable, Chart.js):
  - **Equilibri de flexió**: Y_F·Y_S de cada roda en funció de x₁ (el del pinyó, multiplicat per
    σ_FP2 / σ_FP1). On es creuen les corbes, S_F1 = S_F2. Marca l'equilibri (cercle), el x₁ actual
    (línia discontínua) i les zones amb soscavament o cap prim (ombrejades).
  - **Lliscament específic** al llarg de la línia d'engranament.

## Vistes

- **Engranament**: la parella engranant, amb animació. El pinyó gira en sentit antihorari i és el
  motor; es mostra la línia d'acció activa i els punts de contacte sobre el flanc del pinyó, que
  apareixen a l'inici del contacte (A) i desapareixen al final (E). A *Vista* es tria què es veu
  (també al PDF); amb la línia d'engranament, els punts de contacte es veuen sempre.
- **Generació** (botó ✂), per al pinyó o per a la roda:
  - ventall fix de posicions de la cremallera al voltant d'un buit, com a la figura clàssica;
  - animació del tall de la peça en brut durant una volta sencera;
  - línies de referència: d, d_b, línia de rodolament, desplaçament x·m, angle α i límit de
    soscavament (d/2)·sin²α.
- Velocitat de l'animació regulable (×0,05 – ×2), zoom amb la roda del ratolí o pessigant, i
  desplaçament arrossegant.

## Models

Botó **Models** de la pantalla principal. Obre una finestra per triar un model de motocicleta i una de
les seves marxes; en tocar-la, z₁, z₂, m, a, el % d'ús de la marxa, i T₁ i n₁ del model es copien a
Dades i s'aplica Equi.Res. El joc, el perfil i la resta de dades de capacitat no canvien.

Els models surten de `models.json` (UTF-8), que es torna a llegir cada vegada que s'obre la finestra:

```json
{ "id": 9, "grup": 2, "numero": 9, "nom": "Impala (5m)", "a": 43, "marxes": [
  { "z1": 10, "z2": 26, "m": 2.25, "tpc": 5 },
  { "z1": 13, "z2": 21, "m": 2.5, "tpc": 10 },
  { "z1": 17, "z2": 19, "m": 2.25, "tpc": 20 },
  { "z1": 18, "z2": 15, "m": 2.5, "tpc": 30 },
  { "z1": 22, "z2": 15, "m": 2.25, "tpc": 35 }
], "pot": 13.32, "t": 22.71, "rp": 2.650 }
```

- Les marxes van en ordre, des de la primera. Els decimals s'escriuen amb punt i els números, sense cometes.
- `tpc` és el % d'ús de la marxa (més gran que 0 i com a màxim 100). Els d'un model han de sumar 100 (ho
  comproven els tests). És opcional: si una marxa no en té, es manté el % que hi hagi a Dades.
- `pot` (kW) i `t` (N·m) són la potència i el parell del motor, i `rp` (més gran que 1), la reducció
  primària: dents de la roda primària / dents del pinyó primari. Amb aquests valors es calculen els de
  l'eix del pinyó, sense pèrdues i iguals per a totes les marxes: T₁ = t · rp i n₁ = 9550 · pot / (t · rp).
  Són opcionals: si en falta algun, es mantenen els T₁ i n₁ que hi hagi a Dades.
- `id`, `grup` i `numero` només són informatius: l'aplicació no els fa servir.
- Si hi ha cap error, la finestra indica a quin model i marxa és, i no es carrega cap model.
- Amb a = 43 mm, el mòdul depèn de z₁ + z₂: 2 si sumen de 40 a 43, 2,25 de 36 a 38 i 2,5 de 32 a 34
  (ho comproven els tests).

## PDF

Botó **PDF** de la pantalla principal. Genera un A4 de dues pàgines (jsPDF, carregat només en
demanar-lo):

1. Dibuix vectorial de la parella, en la posició actual, a escala normalitzada (ISO 5455: 1:1,
   2:1, 1:2…) amb les capes visibles, i el bloc **Dades fabricació**.
2. **Dades** (valors d'entrada), avisos i **Resultats**.

El botó queda desactivat mentre les entrades no donen cap parella vàlida, perquè el PDF sempre
correspongui als valors que es veuen a Dades. Al peu de cada pàgina hi ha l'adreça des d'on s'ha
obert l'aplicació; si s'executa en local, la pública (https://jordirosg.github.io/GearCalc/).

## Aplicació instal·lable (PWA)

Es pot instal·lar al mòbil o a l'ordinador («Afegeix a la pantalla d'inici» / «Instal·la») i funciona
sense connexió. El service worker (`sw.js`) va primer a la xarxa per als fitxers propis, de manera
que les versions noves arriben soles quan hi ha connexió (comprova sempre amb el servidor si han
canviat, sense refiar-se de la memòria cau HTTP); Chart.js es desa a la memòria cau.
Si s'afegeix un fitxer nou a l'aplicació, cal afegir-lo a la llista `FITXERS` de `sw.js` i pujar `VERSIO`.

Les icones (`icones/`) es generen amb perfils reals tallats per la cremallera: `node eines/icona.mjs any`
i `node eines/icona.mjs maskable`, i després `rsvg-convert` per als PNG.

## Configuració

Botó ⚙ de la pantalla principal. Es desa al navegador (localStorage) i s'aplica en cada arrencada:

- **Valors per defecte**: z₁, z₂, m, a, perfil i joc de funcionament j_n (inicialment 0,150 mm).
  Els valors inicials es defineixen només a `CONFIG_PER_DEFECTE` (`js/configuracio.js`).
- **Fatiga i gruix al cap**: corba Y_N (per a Equi.Res. i la capacitat a flexió) i gruix mínim al
  cap s_a, el llindar de l'avís de gruix al cap petit i un dels límits d'Equi.Res. (inicialment 0,3 m).
- **Tema**: sistema, clar o fosc.
- **Colors** de perfil i farciment (amb opacitat) del pinyó, la roda i l'eina, i dels eixos i
  circumferències. Es desen per a cada tema.

## Ús en local

No cal instal·lar res: n'hi ha prou de servir la carpeta amb qualsevol servidor web estàtic
(els mòduls ES no funcionen obrint el fitxer directament amb `file://`). Per exemple:

```sh
python -m http.server 8000
```

i obrir http://localhost:8000/.

## Tests

Les funcions de càlcul són pures i estan separades de la interfície. Els tests fan servir el
corredor integrat de Node (versió 18 o superior):

```sh
npm test        # equival a: node --test
```

Comproven, entre d'altres: el repartiment de desplaçaments, el joc nul, el joc de fons de cada
perfil, que la dent tallada no penetra la cremallera, que la traça de l'eina coincideix amb
l'evolvent i la trocoide analítiques, i que els punts de contacte cauen sobre les dues involutes.

## Lletra

La interfície fa servir **TikTok Sans** (SIL Open Font License 1.1, `css/lletra/OFL.txt`), allotjada amb
l'aplicació. `TikTokSans.woff2` és una versió modificada de l'original de
[Google Fonts](https://github.com/google/fonts/tree/main/ofl/tiktoksans) (versió 4.000): inclinada 2°, amb
els pesos de 400 a 700 i només els caràcters llatins, grecs, subíndexs i símbols que calen. Les icones i √
surten amb la lletra del sistema. Es genera amb fontTools (`pip install fonttools brotli`):

```sh
fonttools varLib.instancer "TikTokSans[opsz,slnt,wdth,wght].ttf" slnt=-2 opsz=14 wdth=100 wght=400:700 -o inclinada.ttf
fonttools subset inclinada.ttf --flavor=woff2 --layout-features+=tnum --output-file=TikTokSans.woff2 \
  --unicodes=U+20-7E,U+A0-17F,U+370-3FF,U+2010-203A,U+2070-209F,U+20AC,U+2190-2193,U+2200-22FF,U+25A0-25FF
```

## Estructura

```
index.html            pàgina única: llenç a pantalla completa i calaix d'entrada
css/styles.css        estils (temes clar i fosc)
css/lletra/           lletra de la interfície: TikTok Sans i la seva llicència (OFL); el PDF fa servir DejaVu Sans
js/ui.js              interfície: entrades, resultats, dibuix i navegació
js/geometry.js        càlculs purs: parella, tall per cremallera, contorns, contacte, lliscament
js/flexio.js          equilibri de resistència a flexió (ISO 6336-3)
js/capacitat.js       capacitat de càrrega (ISO 6336): materials, flexió, pitting, parell i potència
js/models.js          lectura i validació dels models de motocicleta (models.json)
js/generacio.js       vista de generació (ventall i animació del tall)
js/charts.js          gràfics d'equilibri de flexió i de lliscament específic (Chart.js des del CDN)
js/configuracio.js    configuració: valors per defecte, tema i colors
js/pdf.js             exportació a PDF
js/vendor/            jsPDF 4.2.1 (MIT) i subconjunt de la font DejaVu Sans
models.json           models de motocicleta i les seves marxes
manifest.webmanifest  manifest de la PWA
sw.js                 service worker (funcionament sense connexió)
icones/               icones de l'aplicació
eines/icona.mjs       generador de les icones
tests/                tests amb node --test
```

## Convencions

- Unitats en mm i graus a la interfície; angles interns en radiants.
- Codi i interfície en català.
