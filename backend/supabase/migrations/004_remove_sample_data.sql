-- New shops start empty: the shopkeeper says amounts himself ("100 ka namak"), so no demo
-- customers, history or fixed price list are needed. The public demo (/counter?demo) keeps its
-- sample shop in the browser. This removes the optional sample-data function added in 003.
drop function if exists public.kathai_seed_sample(uuid);
