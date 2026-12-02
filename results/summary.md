# Card scanner accuracy, 2026-12-02

594 images of 97 Riftbound cards through claude-haiku-5-5 + our matcher (1 cards skipped: image would not download). Errors: 0.

"Right printing" counts a twin with the identical picture (a promo and its booster card share art) as right: the photo cannot tell them apart and the picker offers both.

### All images

| | images | right printing | right card (any printing) | in the "Wrong card?" picker | wrong card marked "Match" |
|---|---:|---:|---:|---:|---:|
| all | 594 | 92.9% | 97.8% | 98.0% | 0.2% |

### By photo condition

| | images | right printing | right card (any printing) | in the "Wrong card?" picker | wrong card marked "Match" |
|---|---:|---:|---:|---:|---:|
| glare | 99 | 94.9% | 99.0% | 99.0% | 0.0% |
| foil sheen | 99 | 92.9% | 98.0% | 98.0% | 1.0% |
| far and small | 99 | 87.9% | 94.9% | 96.0% | 0.0% |
| dim light | 99 | 92.9% | 98.0% | 98.0% | 0.0% |
| tilted on a table | 99 | 92.9% | 98.0% | 98.0% | 0.0% |
| clean | 99 | 96.0% | 99.0% | 99.0% | 0.0% |

### By kind of card

| | images | right printing | right card (any printing) | in the "Wrong card?" picker | wrong card marked "Match" |
|---|---:|---:|---:|---:|---:|
| base | 240 | 98.3% | 100.0% | 100.0% | 0.4% |
| alt art | 120 | 99.2% | 99.2% | 99.2% | 0.0% |
| overnumbered / signature | 72 | 87.5% | 93.1% | 94.4% | 0.0% |
| promo | 78 | 64.1% | 91.0% | 91.0% | 0.0% |
| battlefield | 54 | 100.0% | 100.0% | 100.0% | 0.0% |
| rune | 30 | 100.0% | 100.0% | 100.0% | 0.0% |

### When the page says…

| confidence | images | share of scans | right printing |
|---|---:|---:|---:|
| high | 465 | 78.3% | 99.8% |
| medium | 92 | 15.5% | 72.8% |
| low | 37 | 6.2% | 56.8% |

### Look-alike printings (second call comparing pictures)

| twin check | images | right printing |
|---|---:|---:|
| promo-twin | 96 | 68.8% |
| picked | 106 | 99.1% |
| none | 385 | 98.7% |
| unsure | 7 | 14.3% |

Latency (model calls, both steps): median 1.38 s, 90th percentile 2.58 s. Cost of this whole run: US$0.178; per Haiku scan US$0.00030.

### Wrong cards marked "Match" (up to 25)

| truth | condition | returned | read |
|---|---|---|---|
| spoiler-rad-181-yone-blademaster Yone, Blademaster | foil sheen | spoiler-rad-181s-yone-blademaster | {"isTradingCard":true,"game":"riftbound","name":"Yone","setCode":"RAD","collectorNumber":"181/167","promoStamp":false,"language":"en"} |
