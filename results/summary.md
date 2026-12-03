# Card scanner accuracy, 2026-12-03

594 images of 97 Riftbound cards through claude-haiku-5-5 + our matcher (1 cards skipped: image would not download). Errors: 0.

"Right printing" counts a twin with the identical picture (a promo and its booster card share art) as right: the photo cannot tell them apart and the picker offers both.

### All images

| | images | right printing | right card (any printing) | in the "Wrong card?" picker | wrong card marked "Match" |
|---|---:|---:|---:|---:|---:|
| all | 594 | 92.8% | 97.8% | 97.8% | 0.3% |

### By photo condition

| | images | right printing | right card (any printing) | in the "Wrong card?" picker | wrong card marked "Match" |
|---|---:|---:|---:|---:|---:|
| far and small | 99 | 88.9% | 96.0% | 96.0% | 0.0% |
| dim light | 99 | 90.9% | 97.0% | 98.0% | 0.0% |
| glare | 99 | 94.9% | 99.0% | 99.0% | 0.0% |
| foil sheen | 99 | 92.9% | 98.0% | 97.0% | 2.0% |
| clean | 99 | 94.9% | 99.0% | 99.0% | 0.0% |
| tilted on a table | 99 | 93.9% | 98.0% | 98.0% | 0.0% |

### By kind of card

| | images | right printing | right card (any printing) | in the "Wrong card?" picker | wrong card marked "Match" |
|---|---:|---:|---:|---:|---:|
| base | 240 | 97.9% | 99.6% | 100.0% | 0.4% |
| alt art | 120 | 99.2% | 99.2% | 99.2% | 0.0% |
| overnumbered / signature | 72 | 88.9% | 94.4% | 94.4% | 0.0% |
| promo | 78 | 64.1% | 91.0% | 91.0% | 0.0% |
| battlefield | 54 | 100.0% | 100.0% | 100.0% | 0.0% |
| rune | 30 | 96.7% | 100.0% | 96.7% | 3.3% |

### When the page says…

| confidence | images | share of scans | right printing |
|---|---:|---:|---:|
| high | 468 | 78.8% | 99.6% |
| medium | 93 | 15.7% | 74.2% |
| low | 32 | 5.4% | 50.0% |
| none | 1 | 0.2% | 0.0% |

### Look-alike printings (second call comparing pictures)

| twin check | images | right printing |
|---|---:|---:|
| promo-twin | 96 | 69.8% |
| picked | 103 | 98.1% |
| none | 389 | 98.2% |
| unsure | 6 | 16.7% |

Latency (model calls, both steps): median 1.16 s, 90th percentile 2.34 s. Cost of this whole run: US$0.176; per Haiku scan US$0.00030.

### Wrong cards marked "Match" (up to 25)

| truth | condition | returned | read |
|---|---|---|---|
| spoiler-rad-181-yone-blademaster Yone, Blademaster | foil sheen | spoiler-rad-181s-yone-blademaster | {"isTradingCard":true,"game":"riftbound","name":"Yone","setCode":"RAD","collectorNumber":"181/167","promoStamp":false,"language":"en"} |
| tcg-696614 Fury Rune | foil sheen | tcg-662900 | {"isTradingCard":true,"game":"riftbound","name":"Fury Rune","setCode":"OGN","collectorNumber":"007/298","promoStamp":false,"language":"en"} |
