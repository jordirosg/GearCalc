# gearcalc
Aplicación web HTML + JavaScript puro (sin frameworks, sin build).
Cálculo de engranajes cilíndricos de evolvente según ISO 21771 / ISO 53-1998.
El perfil de los dientes debe ser el resultante de una generacion por cremallera ISO 53-1998. Debe poder contemplar los posibles perfiles A,B,C,D de la norma, y además el perfil S (Stub, fuera de norma): como el C con haP y hfP multiplicados por 0,8
Cálculo de engranajes por pareja piñón/rueda, dando: numero de dientes, modulo, distancia entre centros. Estos valores deben poder entrarse como variables
Inicialmente, y al cambiar z1, z2, m, la distancia entre centros, el juego, el perfil, el material (σ_Flim o tipo de acero), n1, las horas de vida, el % de uso de la marcha, la curva Y_N o s_a mínimo, se propone el reparto de igual resistencia a flexión (Equi.Res., ISO 6336-3), limitado a la zona admisible (sin socavado y con s_a ≥ mínimo): si queda fuera, el límite más cercano, indicándolo; si no hay zona admisible, no se limita, y también se indica. Si no existe el reparto al abrir, igualdad de espesor base (ebp/ebr = 1). La relación ebp/ebr debe poder cambiar con un control deplazable.
El canvas debe ocupar toda la pantalla y la entrada de valores debe hacerse con una pantalla tipo drawer que se muestra y oculta.
La disposicion en pantalla debe ser vertical (para su visualizacion en smartphones) con el piñon arriba y la rueda abajo


## Estructura
- index.html, css/styles.css, js/ (módulos ES: geometry.js, flexio.js, capacitat.js, models.js, ui.js, charts.js, generacio.js, configuracio.js, pdf.js)
- models.json: modelos de motocicleta y sus marchas (botón Models); se lee cada vez que se abre la ventana. Con a = 43 mm, el módulo depende de z1 + z2: 2 si suman de 40 a 43, 2,25 de 36 a 38 y 2,5 de 32 a 34. tpc (opcional) es el % de uso de la marcha, que también se copia a Dades; los de un modelo suman 100. pot (kW) y t (N·m), del motor, y rp (reducción primaria) son opcionales y del modelo: con los tres, se copian a Dades T₁ = t · rp y n₁ = 9550 · pot / (t · rp)
- js/vendor/: jsPDF y fuente DejaVu (subconjunto) para el PDF
- PWA: manifest.webmanifest, sw.js (al añadir ficheros, actualizar FITXERS y VERSIO), icones/
- Gráficos con Chart.js (CDN); perfil del diente dibujado en <canvas> o SVG

## Convenciones
- Unidades en mm y grados; ángulos internos en radianes
- Interfaz y código (variables, funciones, comentarios, textos) en catalán
- Funciones de cálculo puras y separadas de la UI, con tests en tests/
