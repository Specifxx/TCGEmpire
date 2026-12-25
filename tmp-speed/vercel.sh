m(){ vercel metrics "$@" --scope "$S" --token "$T" >"/tmp/o/$K" 2>&1; }
mkdir -p /tmp/o; vercel metrics schema vercel.function_invocation.ttfb_ms --scope "$S" --token "$T" > /tmp/o/00schemaF 2>&1
vercel metrics schema vercel.cdn_request.count --scope "$S" --token "$T" > /tmp/o/01schemaC 2>&1
for p in dexcompare mtgcompare riftcompare; do (
 K=$p-a-ttfb75; m vercel.function_invocation.ttfb_ms -p $p --aggregation p75 --since 1d --group-by route -n 25
 K=$p-b-ttfb95; m vercel.function_invocation.ttfb_ms -p $p --aggregation p95 --since 1d --group-by route -n 25
 K=$p-c-cpu; m vercel.function_invocation.function_cpu_time_ms -p $p --aggregation p75 --since 1d --group-by route -n 15
 K=$p-d-mem; m vercel.function_invocation.peak_memory_mb -p $p --aggregation max --since 1d -n 5
 K=$p-e-thr; m vercel.function_invocation.cpu_throttle_percent -p $p --aggregation p95 --since 1d -n 5
 K=$p-f-cache; m vercel.cdn_request.count -p $p --since 1d --group-by cache_result -n 15
 K=$p-g-hourly; m vercel.function_invocation.ttfb_ms -p $p --aggregation p75 --since 1d --granularity 1h
 K=$p-h-cold; m vercel.function_invocation.count -p $p --since 1d --group-by function_start_type -n 8
) & done; wait
for f in /tmp/o/*; do echo "##### $f"; sed 's/  */ /g' $f | cut -c1-260 | head -75; done
