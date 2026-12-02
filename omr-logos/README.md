# District logos for the OMR Sheet Builder

One PNG per district, named after the district in lower case with dashes: `jalgaon.png`, `chhatrapati-sambhajinagar.png`. The builder picks it up by itself when that district is chosen. A district with no file here shows **Upload logo** in the builder; an uploaded logo is used for that one sheet, and the OMR creator is asked to add it here for next time. See `tools/omr-mail/README.md`.

**Current set:** all 36 Maharashtra districts, from the "District Logos" Drive folder (December 2026). A few names differ from the files in Drive:

| File here | From Drive file | Note |
|---|---|---|
| `ahilyanagar.png` | Ahmednagar Zilla Parishad | "Ahmednagar" also finds it |
| `chhatrapati-sambhajinagar.png` | Aurangabad Zilla Parishad | **The Maharashtra state seal, not a district logo; replace when the ZP logo is available** |
| `buldhana.png` | Buldhana Zilla Parishad | **The same state seal as above; replace when the ZP logo is available** |
| `akola.png` | Akole Zilla Parishad | The seal reads अकोला जिल्हा परिषद |
| `dharashiv.png` | Dharashiv logo | "Osmanabad" also finds it |
| `mumbai.png` | Mumbai Municipal corporation Logo | Used for Mumbai City and Mumbai Suburban |

Other old spellings that also find a logo (set in `LOGO_ALIASES`, omr-builder.js): Ahmadnagar, Sambhajinagar, Raigarh - MH, Gondiya. "Aurangabad" is deliberately not aliased, because Bihar has an Aurangabad district too.

No logos yet for Chhattisgarh, Madhya Pradesh or Bihar districts.
