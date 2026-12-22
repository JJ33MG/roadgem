-- Own traffic (22 Dec): trips and visits from our own scripts are kept but left out of /api/stats.
ALTER TABLE "Trip" ADD COLUMN "internal" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "Visit" ADD COLUMN "internal" BOOLEAN NOT NULL DEFAULT false;

-- Trips proven to be ours: every trip id the Brain's video productions name as planned by us
-- (ai-workflow productions/roamgem_reels: reel scripts, story/pilot specs and kits, 5-22 Dec). Other older trips
-- cannot be told apart from real visitors (no user agent was stored) and stay as they are.
UPDATE "Trip" SET "internal" = true WHERE "id" IN (
  'cmxan093v0002pnyc646lv8qp',
  'cmxcqf0d400fuj6n5iecp429c',
  'cmxe5u90k004n14051cf62yvl',
  'cmxflath200bi1405lwpgdi8l',
  'cmxflbe4g00ci1405207ds79e',
  'cmxh0s1kx00451j4zfir21gau',
  'cmxh0sa6t00821j4zc9facq0r',
  'cmxig7imo002sa4agvsmeqnlz',
  'cmxig8a710063a4ag4ohc4i3y',
  'cmxjvnr9k006noomxy6jwisqh',
  'cmxjvo6ml0092oomx4nw2duoc',
  'cmxlb24710070aotm6mpyje0v',
  'cmxlb5cm100dcaotm9tkapuh0',
  'cmxmql6t400dn5aocxo2t360j',
  'cmxmql7hu00dp5aocbjs1cf5n',
  'cmxo5z3gj00oo5aoc3o76614e',
  'cmxo5zkt700p55aoc9mn26i43',
  'cmxplg3np002uoe3vq0x1fc8z',
  'cmxplg6j2005roe3vvw186r6i',
  'cmxr0t3no00au67xfabuzx3ln',
  'cmxr0txh500c267xfqc5109rs',
  'cmxr0v3za00i067xfq94rxg05',
  'cmxsg97yn001sa8flvml3av5g',
  'cmxsg9b81002ga8fl8amgev6j',
  'cmxsgafvf003ga8flweb14fdl',
  'cmxsgblo100ara8fluza50gwk',
  'cmxtvo2e8002612sffao5r8h7',
  'cmxtvoile002n12sfn0x9ahfy',
  'cmxvb4lf90060uiz2o3i43x72',
  'cmxvb4lit007euiz2sl7367qk',
  'cmxwqln780090a3uvfbplfu0l',
  'cmxwqlph60094a3uvdo98uafb',
  'cmxxgbyzl0004jjh8e0vmgscx',
  'cmxxnn15i00f99fm7tfxspsy1',
  'cmxy609aw002fn1k3sf1q1l5i',
  'cmxy6617s00fsn1k3oeggt9my',
  'cmxz19dw0003xb39s6h7btl0g',
  'cmxz19fiz0072b39sa82qn7yb',
  'cmxz1n6hf00wyb39s6rgpbxe9'
);
