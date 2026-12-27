-- KEYS[1] = flashstream:sale:{sale_id}:stock
-- KEYS[2] = flashstream:sale:{sale_id}:claimed_users
-- ARGV[1] = quantity
-- ARGV[2] = userId

local qty = tonumber(ARGV[1])
redis.call('INCRBY', KEYS[1], qty)
redis.call('SREM', KEYS[2], ARGV[2])
return 'RESTORED'
