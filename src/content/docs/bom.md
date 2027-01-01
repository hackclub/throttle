your BOM ( bill of materials ) is the list of parts you need for your build. the submit button doesn't check for one, but reviewers use it to check your plan, so please add it before you submit.

## Where it goes

put a file called `bom.csv` in the **root of your repo**, next to your README. Throttle reads it from GitHub, so your repo has to be public and the file has to be pushed.

you don't have to write it by hand. open the BOM tab on your project, fill in your parts and copy the file from there.

## Columns

four columns, in this order: `part,qty,unit_price,link`

- `part`: what it is, with enough detail that someone else could order it.
- `qty`: how many.
- `unit_price`: the price of one in **USD**, without a `$` sign.
- `link`: where you're buying it.

## Example

```csv
part,qty,unit_price,link
RATE 1505 4300kV motor,4,7.19,https://click.world.taobao.com/_b.RcEIyQ
RATE S30 Pro carbon frame,1,23.06,https://click.world.taobao.com/_b.6cEImS
HQProp T3x3x3 props (2 pairs),1,1.88,https://click.world.taobao.com/_b.0cEJ5z
RATE M10 GPS module,1,8.80,https://click.world.taobao.com/_b.tcEIm7
Cyclone 1W 5.8GHz VTX,1,14.00,https://click.world.taobao.com/_b.zcEIzr
RATE 5.8GHz RHCP antenna,1,5.80,https://click.world.taobao.com/_b.ecEImU
RATE 90mm ELRS antenna,1,0.95,https://click.world.taobao.com/_b.3cEIO4
CADDX Ratel 2 19mm camera,1,28.64,https://www.aliexpress.com/item/1005009304280288.html
GNB 4S 850mAh LiHV battery,1,20.10,https://shopee.com.my/Gaoneng-GNB-15.2HV-850mAh-120C-4S-Lipo-Battery-with-XT30-Plug-GNB850-120-4S-i.92575144.18545880487
XT30 connector + cable,1,0.64,https://click.world.taobao.com/_b.acEJqe
470uF low ESR capacitor,1,0.42,https://click.world.taobao.com/_b.ecEuQ7
```

sample build by Anson.

## How it works with your grant

your grant is the **total cost you enter when you submit**, up to your approved design hours × your tier rate. your BOM should add up to that number. [Tier rates](/docs/tiers) has the math.

reviewers check that the parts match your design and that you actually need everything on the list.

if your parts cost less than what your hours can pay for, the design hours you didn't use turn into fuel.

if they cost more, you can put more design work into your project before you submit, make the BOM cheaper, or cover the rest another way. log a few more hours than you need, in case some don't get approved.

## Tips

- only add tools you actually need to buy for this build.
- the radio you need to fly it can go in too.
- already own a part? add it at its real price with a note. your grant only covers what you still need to buy.
- check the weight of each part, because a plane that's too heavy won't fly.
- prices change, so update the file if you switch parts before you submit.
