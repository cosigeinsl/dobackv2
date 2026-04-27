#!/bin/bash

# Security Findings Header
curl -s -X POST http://localhost:3000/api/elements -H "Content-Type: application/json" -d '{"type":"text","x":1100,"y":120,"width":250,"height":30,"text":"SECURITY FINDINGS","fontSize":20,"fontFamily":"Segoe UI","color":"#e94560","backgroundColor":"transparent"}'

# CRITICAL Box
curl -s -X POST http://localhost:3000/api/elements -H "Content-Type: application/json" -d '{"type":"rectangle","x":1100,"y":160,"width":250,"height":180,"fillStyle":"solid","backgroundColor":"#2d1b2e","strokeColor":"#e94560","strokeWidth":3}'
curl -s -X POST http://localhost:3000/api/elements -H "Content-Type: application/json" -d '{"type":"text","x":1110,"y":170,"width":230,"height":25,"text":"CRITICAL (4)","fontSize":16,"fontFamily":"Segoe UI","color":"#e94560","backgroundColor":"transparent"}'
curl -s -X POST http://localhost:3000/api/elements -H "Content-Type: application/json" -d '{"type":"text","x":1110,"y":200,"width":230,"height":35,"text":"1. Transaccion incompleta","fontSize":12,"fontFamily":"Consolas","color":"#ff6b6b","backgroundColor":"transparent"}'
curl -s -X POST http://localhost:3000/api/elements -H "Content-Type: application/json" -d '{"type":"text","x":1110,"y":228,"width":230,"height":35,"text":"2. God Files Frontend","fontSize":12,"fontFamily":"Consolas","color":"#ff6b6b","backgroundColor":"transparent"}'
curl -s -X POST http://localhost:3000/api/elements -H "Content-Type: application/json" -d '{"type":"text","x":1110,"y":256,"width":230,"height":35,"text":"3. Math.random() (277 inst)","fontSize":12,"fontFamily":"Consolas","color":"#ff6b6b","backgroundColor":"transparent"}'
curl -s -X POST http://localhost:3000/api/elements -H "Content-Type: application/json" -d '{"type":"text","x":1110,"y":284,"width":230,"height":35,"text":"4. Controllers Prisma directo","fontSize":12,"fontFamily":"Consolas","color":"#ff6b6b","backgroundColor":"transparent"}'

# HIGH Box
curl -s -X POST http://localhost:3000/api/elements -H "Content-Type: application/json" -d '{"type":"rectangle","x":1100,"y":350,"width":250,"height":160,"fillStyle":"solid","backgroundColor":"#2d2d1b","strokeColor":"#eab308","strokeWidth":3}'
curl -s -X POST http://localhost:3000/api/elements -H "Content-Type: application/json" -d '{"type":"text","x":1110,"y":360,"width":230,"height":25,"text":"HIGH (12)","fontSize":16,"fontFamily":"Segoe UI","color":"#eab308","backgroundColor":"transparent"}'
curl -s -X POST http://localhost:3000/api/elements -H "Content-Type: application/json" -d '{"type":"text","x":1110,"y":390,"width":230,"height":30,"text":"1. ObservabilityController mock","fontSize":11,"fontFamily":"Consolas","color":"#fde047","backgroundColor":"transparent"}'
curl -s -X POST http://localhost:3000/api/elements -H "Content-Type: application/json" -d '{"type":"text","x":1110,"y":415,"width":230,"height":30,"text":"2. 3 KPI implementations","fontSize":11,"fontFamily":"Consolas","color":"#fde047","backgroundColor":"transparent"}'
curl -s -X POST http://localhost:3000/api/elements -H "Content-Type": application/json" -d '{"type":"text","x":1110,"y":440,"width":230,"height":30,"text":"3. JWT en localStorage (XSS)","fontSize":11,"fontFamily":"Consolas","color":"#fde047","backgroundColor":"transparent"}'
curl -s -X POST http://localhost:3000/api/elements -H "Content-Type: application/json" -d '{"type":"text","x":1110,"y":465,"width":230,"height":30,"text":"4. FleetMind sin circuit breaker","fontSize":11,"fontFamily":"Consolas","color":"#fde047","backgroundColor":"transparent"}'

echo "Security findings done"
