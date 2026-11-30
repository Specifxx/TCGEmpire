# Card scanner accuracy, 2026-11-30

594 images of 97 Riftbound cards through claude-haiku-5-5 + our matcher (1 cards skipped: image would not download). Errors: 0.

"Right printing" counts a twin with the identical picture (a promo and its booster card share art) as right: the photo cannot tell them apart and the picker offers both.

### All images

| | images | right printing | right card (any printing) | in the "Wrong card?" picker | wrong card marked "Match" |
|---|---:|---:|---:|---:|---:|
| all | 594 | 92.1% | 97.6% | 97.8% | 0.7% |

### By photo condition

| | images | right printing | right card (any printing) | in the "Wrong card?" picker | wrong card marked "Match" |
|---|---:|---:|---:|---:|---:|
| far and small | 99 | 86.9% | 94.9% | 96.0% | 0.0% |
| glare | 99 | 93.9% | 99.0% | 99.0% | 1.0% |
| clean | 99 | 96.0% | 99.0% | 99.0% | 0.0% |
| tilted on a table | 99 | 93.9% | 98.0% | 98.0% | 0.0% |
| dim light | 99 | 90.9% | 97.0% | 98.0% | 1.0% |
| foil sheen | 99 | 90.9% | 98.0% | 97.0% | 2.0% |

### By kind of card

| | images | right printing | right card (any printing) | in the "Wrong card?" picker | wrong card marked "Match" |
|---|---:|---:|---:|---:|---:|
| base | 240 | 97.1% | 99.2% | 100.0% | 0.8% |
| alt art | 120 | 99.2% | 99.2% | 99.2% | 0.0% |
| overnumbered / signature | 72 | 87.5% | 94.4% | 94.4% | 1.4% |
| promo | 78 | 62.8% | 91.0% | 91.0% | 0.0% |
| battlefield | 54 | 100.0% | 100.0% | 100.0% | 0.0% |
| rune | 30 | 96.7% | 100.0% | 96.7% | 3.3% |

### When the page says…

| confidence | images | share of scans | right printing |
|---|---:|---:|---:|
| high | 462 | 77.8% | 99.1% |
| medium | 96 | 16.2% | 71.9% |
| low | 36 | 6.1% | 55.6% |

### Look-alike printings (second call comparing pictures)

| twin check | images | right printing |
|---|---:|---:|
| promo-twin | 96 | 67.7% |
| picked | 104 | 95.2% |
| none | 387 | 98.2% |
| unsure | 7 | 42.9% |

Latency (model calls, both steps): median 1.54 s, 90th percentile 3.26 s. Cost of this whole run: US$0.177; per Haiku scan US$0.00030.

### Wrong cards marked "Match" (up to 25)

| truth | condition | returned | read |
|---|---|---|---|
| spoiler-rad-181-yone-blademaster Yone, Blademaster | glare | spoiler-rad-181s-yone-blademaster | {"isTradingCard":true,"game":"riftbound","name":"Yone","setCode":"RAD","collectorNumber":"181/167","promoStamp":false,"language":"en"} |
| spoiler-rad-181-yone-blademaster Yone, Blademaster | foil sheen | spoiler-rad-181s-yone-blademaster | {"isTradingCard":true,"game":"riftbound","name":"Yone","setCode":"RAD","collectorNumber":"181/167","promoStamp":false,"language":"en"} |
| unl-226-star-219 Jhin, Virtuoso | dim light | unl-226-219 | {"isTradingCard":true,"game":"riftbound","name":"Virtuoso","setCode":"UNL","collectorNumber":"226/219","promoStamp":false,"language":"en"} |
| tcg-696614 Fury Rune | foil sheen | tcg-662900 | {"isTradingCard":true,"game":"riftbound","name":"Fury Rune","setCode":"OGN","collectorNumber":"007/298","promoStamp":false,"language":"en"} |
