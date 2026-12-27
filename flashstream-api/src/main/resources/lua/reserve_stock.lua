-- KEYS[1] = flashstream:sale:{sale_id}:meta (Hash: status, startEpochMs, endEpochMs, price)
-- KEYS[2] = flashstream:sale:{sale_id}:stock (String integer)
-- KEYS[3] = flashstream:sale:{sale_id}:claimed_users (Set)
-- KEYS[4] = flashstream:reservation:{reservation_id} (String JSON)
-- KEYS[5] = flashstream:idempotency:{request_id} (String reservationId)
-- ARGV[1] = userId
-- ARGV[2] = quantity
-- ARGV[3] = nowEpochMs
-- ARGV[4] = reservationId
-- ARGV[5] = reservationJson
-- ARGV[6] = ttlSeconds

local existingReservationId = redis.call('GET', KEYS[5])
if existingReservationId then
    return 'DUPLICATE:' .. existingReservationId
end

local status = redis.call('HGET', KEYS[1], 'status')
if status ~= 'ACTIVE' then
    return 'CAMPAIGN_INACTIVE'
end

local startMs = tonumber(redis.call('HGET', KEYS[1], 'startEpochMs') or '0')
local endMs = tonumber(redis.call('HGET', KEYS[1], 'endEpochMs') or '0')
local nowMs = tonumber(ARGV[3])
if nowMs < startMs or nowMs > endMs then
    return 'CAMPAIGN_OUT_OF_WINDOW'
end

if redis.call('SISMEMBER', KEYS[3], ARGV[1]) == 1 then
    return 'ALREADY_CLAIMED'
end

local qty = tonumber(ARGV[2])
local stock = tonumber(redis.call('GET', KEYS[2]) or '0')
if stock < qty then
    return 'STOCK_EXHAUSTED'
end

redis.call('DECRBY', KEYS[2], qty)
redis.call('SADD', KEYS[3], ARGV[1])
redis.call('SETEX', KEYS[4], tonumber(ARGV[6]), ARGV[5])
redis.call('SETEX', KEYS[5], tonumber(ARGV[6]), ARGV[4])

return 'OK'
