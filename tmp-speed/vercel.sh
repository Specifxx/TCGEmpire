m(){ vercel metrics "$@" --scope "$S" --token "$T" >"/tmp/o/$K" 2>&1; }
mkdir -p /tmp/o; vercel metrics schema vercel.function_invocation.ttfb_ms --scope "$S" --token "$T" > /tmp/o/00schemaF 2>&1
vercel metrics schema vercel.cdn_request.count --scope "$S" --token "$T" > /tmp/o/01schemaC 2>&1
for p in dexcompare mtgcompare riftcompare; do (
 F=vercel.function_invocation
 for a in p50 p95; do K=$p-a-$a; m $F.ttfb_ms -p $p --aggregation $a --since 28m --group-by route -n 25 --granularity 1h; done
 K=$p-b-start; m $F.ttfb_ms -p $p --aggregation p50 --since 28m --group-by functionStartType -n 5 --granularity 1h
 K=$p-b-startn; m $F.count -p $p --since 28m --group-by functionStartType -n 5 --granularity 1h
 K=$p-c-cpu; m $F.function_cpu_time_ms -p $p --aggregation p75 --since 28m --group-by route -n 15 --granularity 1h
 K=$p-d-mem; m $F.peak_memory_mb -p $p --aggregation max --since 28m --granularity 1h
 K=$p-e-thr; m $F.cpu_throttle_percent -p $p --aggregation avg --since 28m --granularity 1h
 K=$p-f-cache; m vercel.cdn_request.count -p $p --since 1d --group-by cacheResult -n 12 --granularity 1d
 K=$p-g-country; m vercel.cdn_request.count -p $p --since 1d --group-by clientIpCountry -n 12 --granularity 1d
) & done; wait
for f in /tmp/o/*; do echo "##### $f"; sed 's/  */ /g' $f | cut -c1-1500 | sed -n "3,60p"; done
