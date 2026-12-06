# Card scanner accuracy, 2026-12-06

594 images of 97 Riftbound cards through claude-haiku-5-5 + our matcher (1 cards skipped: image would not download). Errors: 0.

"Right printing" counts a twin with the identical picture (a promo and its booster card share art) as right: the photo cannot tell them apart and the picker offers both.

### All images

| | images | right printing | right card (any printing) | in the "Wrong card?" picker | wrong card marked "Match" |
|---|---:|---:|---:|---:|---:|
| all | 594 | 91.8% | 97.0% | 98.1% | 0.3% |

### By photo condition

| | images | right printing | right card (any printing) | in the "Wrong card?" picker | wrong card marked "Match" |
|---|---:|---:|---:|---:|---:|
| foil sheen | 99 | 92.9% | 98.0% | 99.0% | 1.0% |
| glare | 99 | 93.9% | 98.0% | 99.0% | 0.0% |
| far and small | 99 | 87.9% | 94.9% | 96.0% | 0.0% |
| dim light | 99 | 90.9% | 97.0% | 98.0% | 0.0% |
| tilted on a table | 99 | 91.9% | 96.0% | 98.0% | 0.0% |
| clean | 99 | 92.9% | 98.0% | 99.0% | 1.0% |

### By kind of card

| | images | right printing | right card (any printing) | in the "Wrong card?" picker | wrong card marked "Match" |
|---|---:|---:|---:|---:|---:|
| base | 240 | 95.0% | 97.1% | 100.0% | 0.8% |
| alt art | 120 | 99.2% | 99.2% | 99.2% | 0.0% |
| overnumbered / signature | 72 | 90.3% | 95.8% | 95.8% | 0.0% |
| promo | 78 | 62.8% | 91.0% | 91.0% | 0.0% |
| battlefield | 54 | 100.0% | 100.0% | 100.0% | 0.0% |
| rune | 30 | 100.0% | 100.0% | 100.0% | 0.0% |

### When the page says…

| confidence | images | share of scans | right printing |
|---|---:|---:|---:|
| high | 465 | 78.3% | 99.6% |
| medium | 93 | 15.7% | 73.1% |
| low | 35 | 5.9% | 40.0% |
| none | 1 | 0.2% | 0.0% |

### Look-alike printings (second call comparing pictures)

| twin check | images | right printing |
|---|---:|---:|
| promo-twin | 95 | 68.4% |
| picked | 97 | 97.9% |
| none | 396 | 97.0% |
| unsure | 6 | 16.7% |

Latency (model calls, both steps): median 1.23 s, 90th percentile 2.28 s. Cost of this whole run: US$0.174; per Haiku scan US$0.00029.

### Wrong cards marked "Match" (up to 25)

| truth | condition | returned | read |
|---|---|---|---|
| spoiler-rad-181-yone-blademaster Yone, Blademaster | clean | spoiler-rad-181s-yone-blademaster | {"isTradingCard":true,"game":"riftbound","name":"Yone","setCode":"RAD","collectorNumber":"181/167","promoStamp":false,"language":"en"} |
| spoiler-rad-181-yone-blademaster Yone, Blademaster | foil sheen | spoiler-rad-181s-yone-blademaster | {"isTradingCard":true,"game":"riftbound","name":"Yone","setCode":"RAD","collectorNumber":"181/167","promoStamp":false,"language":"en"} |
