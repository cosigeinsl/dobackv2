#!/bin/bash

# Modules - Row 1 (green)
curl -s -X POST http://localhost:3000/api/elements -H "Content-Type: application/json" -d '{"type":"rectangle","x":80,"y":240,"width":130,"height":50,"fillStyle":"solid","backgroundColor":"#28a745","strokeColor":"#1e7e34","strokeWidth":2}'
curl -s -X POST http://localhost:3000/api/elements -H "Content-Type: application/json" -d '{"type":"text","x":85,"y":255,"width":120,"height":25,"text":"Panel Control\n/dashboard","fontSize":11,"fontFamily":"Segoe UI","textAlign":"center","color":"#ffffff"}'

curl -s -X POST http://localhost:3000/api/elements -H "Content-Type: application/json" -d '{"type":"rectangle","x":220,"y":240,"width":130,"height":50,"fillStyle":"solid","backgroundColor":"#28a745","strokeColor":"#1e7e34","strokeWidth":2}'
curl -s -X POST http://localhost:3000/api/elements -H "Content-Type: application/json" -d '{"type":"text","x":225,"y":255,"width":120,"height":25,"text":"Estabilidad\n/stability","fontSize":11,"fontFamily":"Segoe UI","textAlign":"center","color":"#ffffff"}'

curl -s -X POST http://localhost:3000/api/elements -H "Content-Type: application/json" -d '{"type":"rectangle","x":360,"y":240,"width":130,"height":50,"fillStyle":"solid","backgroundColor":"#28a745","strokeColor":"#1e7e34","strokeWidth":2}'
curl -s -X POST http://localhost:3000/api/elements -H "Content-Type: application/json" -d '{"type":"text","x":365,"y":255,"width":120,"height":25,"text":"Telemetría\n/telemetry","fontSize":11,"fontFamily":"Segoe UI","textAlign":"center","color":"#ffffff"}'

curl -s -X POST http://localhost:3000/api/elements -H "Content-Type: application/json" -d '{"type":"rectangle","x":500,"y":240,"width":130,"height":50,"fillStyle":"solid","backgroundColor":"#28a745","strokeColor":"#1e7e34","strokeWidth":2}'
curl -s -X POST http://localhost:3000/api/elements -H "Content-Type: application/json" -d '{"type":"text","x":505,"y":255,"width":120,"height":25,"text":"FleetMind (IA)\n/ai","fontSize":11,"fontFamily":"Segoe UI","textAlign":"center","color":"#ffffff"}'

curl -s -X POST http://localhost:3000/api/elements -H "Content-Type: application/json" -d '{"type":"rectangle","x":640,"y":240,"width":130,"height":50,"fillStyle":"solid","backgroundColor":"#28a745","strokeColor":"#1e7e34","strokeWidth":2}'
curl -s -X POST http://localhost:3000/api/elements -H "Content-Type: application/json" -d '{"type":"text","x":645,"y":255,"width":120,"height":25,"text":"Geofences\n/geofences","fontSize":11,"fontFamily":"Segoe UI","textAlign":"center","color":"#ffffff"}'

curl -s -X POST http://localhost:3000/api/elements -H "Content-Type: application/json" -d '{"type":"rectangle","x":780,"y":240,"width":130,"height":50,"fillStyle":"solid","backgroundColor":"#28a745","strokeColor":"#1e7e34","strokeWidth":2}'
curl -s -X POST http://localhost:3000/api/elements -H "Content-Type: application/json" -d '{"type":"text","x":785,"y":255,"width":120,"height":25,"text":"Operaciones\n/operations","fontSize":11,"fontFamily":"Segoe UI","textAlign":"center","color":"#ffffff"}'

curl -s -X POST http://localhost:3000/api/elements -H "Content-Type: application/json" -d '{"type":"rectangle","x":920,"y":240,"width":130,"height":50,"fillStyle":"solid","backgroundColor":"#28a745","strokeColor":"#1e7e34","strokeWidth":2}'
curl -s -X POST http://localhost:3000/api/elements -H "Content-Type: application/json" -d '{"type":"text","x":925,"y":255,"width":120,"height":25,"text":"Reportes\n/reports","fontSize":11,"fontFamily":"Segoe UI","textAlign":"center","color":"#ffffff"}'

# Modules - Row 2 (green + orange)
curl -s -X POST http://localhost:3000/api/elements -H "Content-Type: application/json" -d '{"type":"rectangle","x":80,"y":300,"width":130,"height":50,"fillStyle":"solid","backgroundColor":"#28a745","strokeColor":"#1e7e34","strokeWidth":2}'
curl -s -X POST http://localhost:3000/api/elements -H "Content-Type: application/json" -d '{"type":"text","x":85,"y":315,"width":120,"height":25,"text":"Formación\n/training","fontSize":11,"fontFamily":"Segoe UI","textAlign":"center","color":"#ffffff"}'

curl -s -X POST http://localhost:3000/api/elements -H "Content-Type: application/json" -d '{"type":"rectangle","x":220,"y":300,"width":130,"height":50,"fillStyle":"solid","backgroundColor":"#28a745","strokeColor":"#1e7e34","strokeWidth":2}'
curl -s -X POST http://localhost:3000/api/elements -H "Content-Type: application/json" -d '{"type":"text","x":225,"y":315,"width":120,"height":25,"text":"Administración\n/administration","fontSize":11,"fontFamily":"Segoe UI","textAlign":"center","color":"#ffffff"}'

curl -s -X POST http://localhost:3000/api/elements -H "Content-Type: application/json" -d '{"type":"rectangle","x":360,"y":300,"width":130,"height":50,"fillStyle":"solid","backgroundColor":"#28a745","strokeColor":"#1e7e34","strokeWidth":2}'
curl -s -X POST http://localhost:3000/api/elements -H "Content-Type: application/json" -d '{"type":"text","x":365,"y":315,"width":120,"height":25,"text":"Config Sistema\n/admin","fontSize":11,"fontFamily":"Segoe UI","textAlign":"center","color":"#ffffff"}'

curl -s -X POST http://localhost:3000/api/elements -H "Content-Type: application/json" -d '{"type":"rectangle","x":500,"y":300,"width":130,"height":50,"fillStyle":"solid","backgroundColor":"#28a745","strokeColor":"#1e7e34","strokeWidth":2}'
curl -s -X POST http://localhost:3000/api/elements -H "Content-Type: application/json" -d '{"type":"text","x":505,"y":315,"width":120,"height":25,"text":"Observabilidad\n/observability","fontSize":11,"fontFamily":"Segoe UI","textAlign":"center","color":"#ffffff"}'

curl -s -X POST http://localhost:3000/api/elements -H "Content-Type: application/json" -d '{"type":"rectangle","x":640,"y":300,"width":130,"height":50,"fillStyle":"solid","backgroundColor":"#28a745","strokeColor":"#1e7e34","strokeWidth":2}'
curl -s -X POST http://localhost:3000/api/elements -H "Content-Type: application/json" -d '{"type":"text","x":645,"y":315,"width":120,"height":25,"text":"Base Conocimiento\n/knowledge-base","fontSize":11,"fontFamily":"Segoe UI","textAlign":"center","color":"#ffffff"}'

curl -s -X POST http://localhost:3000/api/elements -H "Content-Type: application/json" -d '{"type":"rectangle","x":780,"y":300,"width":130,"height":50,"fillStyle":"solid","backgroundColor":"#28a745","strokeColor":"#1e7e34","strokeWidth":2}'
curl -s -X POST http://localhost:3000/api/elements -H "Content-Type: application/json" -d '{"type":"text","x":785,"y":315,"width":120,"height":25,"text":"Command Center\nWebSocket","fontSize":11,"fontFamily":"Segoe UI","textAlign":"center","color":"#ffffff"}'

curl -s -X POST http://localhost:3000/api/elements -H "Content-Type: application/json" -d '{"type":"rectangle","x":920,"y":300,"width":130,"height":50,"fillStyle":"solid","backgroundColor":"#fd7e14","strokeColor":"#d96c0a","strokeWidth":2}'
curl -s -X POST http://localhost:3000/api/elements -H "Content-Type: application/json" -d '{"type":"text","x":925,"y":315,"width":120,"height":25,"text":"Speed Analysis\n/speed-analysis","fontSize":11,"fontFamily":"Segoe UI","textAlign":"center","color":"#ffffff"}'

echo "Modules done"
