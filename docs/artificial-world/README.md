# Artificial World

Documentacion tecnica y narrativa del spin-off `Artificial World`.

---

## ⚠️ Producto hermano

Esta documentación describe **Artificial World**, un producto hermano y autónomo. **No es un módulo oficial de DobackSoft (StabilSafe V3)**. El repo principal de DobackSoft está en esta carpeta; Artificial World tiene su propio código en `apps/artificial-world/` y referencias en `laboratorio/` (Desktop).

---

## Que es

`Artificial World` es un sistema local-first, open source y auditable para transformar proyectos complejos en mundos visibles, entendibles y accionables.

Su primera forma publica es `World Reveal`.

Hoy existe ya una primera implementacion funcional en `apps/artificial-world/`, construida como app separada, con snapshot local del repo, mapa de nodos, contradicciones derivadas, modo `forensic`, comparacion contra referencias y memoria persistente local inicial.

Todavia no existe una plataforma completa con ingestion generica de repos, memoria persistente fuera del navegador, coordinacion real de agentes ni despliegue privado de prueba.

---

## Documentos

- `WORLD_REVEAL.md`: define la primera experiencia publica y el MVP de entrada.
- `MODO_ASTILLERO_AUDITABLE.md`: define el modo de construccion, consolidacion y auditoria por fases.
- `PRINCIPIOS_EDITORIALES.md`: reglas para no vender humo ni mezclar vision con realidad.
- `PROMPT_MAESTRO.md`: documento de mando para guiar construccion y decisiones.

---

## Regla de lectura

Si un documento contradice al SSOT oficial en `docs/00-GENERAL/`, prevalece el SSOT.

---

## Relacion con DobackSoft

`DobackSoft` es el primer caso real y auditable para demostrar la utilidad de `Artificial World`.

No debe presentarse como si `Artificial World` ya formara parte del producto comercial principal.

