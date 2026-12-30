# QuickOrbRedeem
A Vencord plugin that adds a button to quickly redeem Nitro Credits when viewing the amount of Orbs you have. On startup, it fetches the current redemption prices of the 1-day and 3-day Nitro Credit SKUs to put as buttons.

> [!NOTE]
> If Discord adds other SKUs down the line, or if you want to just put your own, add the SKU to the `SkuIds` array, however this doesn't do any sort of check if you already own a SKU, and the Nitro redemptions are the only ones that ik of that allow you to redeem multiple times, so I personally wouldn't, but you're more than welcome to do whatever with this.

Horribly thrown together imo, but it works. Here's an example:
![Usage](./assets/example.gif)