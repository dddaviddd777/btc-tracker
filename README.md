# BTC Tracker

Aplicació web progressiva en català per consultar el preu del Bitcoin en dòlars, la mitjana mòbil de 200 setmanes i la cronologia dels halvings i les caigudes.

## Publicació

GitHub Pages pot servir els fitxers estàtics de l’arrel del repositori. L’aplicació consulta els proveïdors des del navegador i manté una còpia de les últimes dades consultades per obrir-se sense connexió. Els recursos de la PWA es resolen dins de la carpeta del projecte.

Per provar-la en local, executa `python3 -m http.server 3000` dins de la carpeta i obre [http://localhost:3000](http://localhost:3000). Des del peu de la pàgina també pots descarregar la versió amb servidor Python i les seves instruccions.

## Dades i atribució

- Històric diari PriceUSD de [Coin Metrics](https://github.com/coinmetrics/data), sota la llicència [CC BY-NC 4.0](https://creativecommons.org/licenses/by-nc/4.0/). El fitxer `public/history.json` converteix la sèrie BTC/USD a parelles de dia UTC i preu i n'arrodoneix els valors a vuit decimals. Per a usos comercials, cal una font amb drets adequats.
- Cotització i variació de 24 hores de [Coinbase Exchange](https://docs.cdp.coinbase.com/exchange/reference/exchangerestapi_getproductstats).
- La cronologia dels halvings enllaça cada bloc al seu explorador.
