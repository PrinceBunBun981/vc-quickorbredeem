import ErrorBoundary from "@components/ErrorBoundary";
import { Button } from "@components/index";
import { Logger } from "@utils/index";
import definePlugin, { IconComponent } from "@utils/types";
import { findByPropsLazy, findCssClassesLazy } from "@webpack";
import { Constants, FluxDispatcher, React, RestAPI, showToast } from "@webpack/common";

const LOG = new Logger("QuickRedeemOrbNitro");
const { OrbsIcon }: { OrbsIcon: IconComponent; } = findByPropsLazy("OrbsIcon");
const FooterClasses = findCssClassesLazy("orbWalletFooter");
const IconClasses = findCssClassesLazy("orbIconAligned", "priceRow");


type NitroSKU = {
    id: string;
    name: string;
    amount: number;
};

const SkuIds = [
    "1298745361602449479", // 1-Day Nitro
    "1333912750274904064" // 3-Day Nitro
];

let NitroSkus: NitroSKU[] | null = null;
let OrbsBalance: number | null = null;

async function fetchSkuPrices() {
    const SkuPricesResponse = await RestAPI.get({
        url: Constants.Endpoints.STOREFRONT_PRODUCTS_BY_SKU_IDS,
        query: {
            sku_ids: SkuIds
        }
    });

    if (SkuPricesResponse.ok) {
        NitroSkus = SkuPricesResponse.body.products.map((product: any) => {
            const sku = product.skus[0];
            const price = Object.values(sku.prices)[0] as any;

            return {
                id: sku.id,
                name: product.name,
                amount: price.country_prices.prices[0].amount
            };
        });

        LOG.log("Processed Nitro SKUs:", NitroSkus);
    }
}

let isRedeeming = false;
async function processRedeem({ skuId, skuName }: { skuId: string; skuName: string; }) {
    if (isRedeeming) return;
    isRedeeming = true;

    try {
        await FluxDispatcher.dispatch({
            type: "ORDER_CREATE_START"
        });

        const CreatedOrder = await RestAPI.post({
            url: Constants.Endpoints.ORDER_CREATE,
            body: {
                billing_facet: {
                    payment_gateway: 8
                },
                order_line_items: [
                    {
                        purchase_type: 1,
                        quantity: 1,
                        sku_id: skuId
                    }
                ]
            }
        });
        if (!CreatedOrder) return;

        const UnsatisfiedConstraints = CreatedOrder.body?.unsatisfied_constraints;
        if (UnsatisfiedConstraints && UnsatisfiedConstraints.length > 0) {
            showToast({ text: `Failed to create order: ${UnsatisfiedConstraints[0].message}`, variant: "critical" });
            return;
        }

        await new Promise(resolve => setTimeout(resolve, 500));

        const SignedOrder = await RestAPI.post({
            url: Constants.Endpoints.ORDER_SIGN(CreatedOrder.body.id),
        });
        if (!SignedOrder) return;

        await FluxDispatcher.dispatch({
            type: "ORDER_CREATE_SUCCESS",
            orderId: CreatedOrder.body.id,
            order: CreatedOrder.body
        });

        showToast({ text: `Successfully redeemed ${skuName}.`, variant: "success" });
    } catch (err: any) {
        LOG.error(`Failed to redeem ${skuName}:`, err);
        showToast({ text: `Failed to redeem ${skuName}: ${err?.body?.error?.message}`, variant: "critical" });

        FluxDispatcher.dispatch({
            type: "ORDER_CREATE_FAIL"
        });
    } finally {
        isRedeeming = false;
    }
}

const RedeemSkuButton = ({ sku, disabled, onRedeem }: {
    sku: NitroSKU;
    disabled: boolean;
    onRedeem: () => Promise<void>;
}) => {
    return (
        <ErrorBoundary noop>
            <Button
                variant="primary"
                style={{ flex: 1 }}
                onClick={onRedeem}
                disabled={disabled}
            >
                <span>
                    Redeem {sku.name} <OrbsIcon size="sm" className={IconClasses.orbIconAligned} color="currentColor" /> {sku.amount}
                </span>
            </Button>
        </ErrorBoundary>
    );
};

const ButtonSection = () => {
    const [redeeming, setRedeeming] = React.useState(false);

    return (
        <React.Fragment>
            {NitroSkus && NitroSkus.map((sku: NitroSKU) => (
                <div key={sku.id} className={FooterClasses.orbWalletFooter}>
                    <RedeemSkuButton
                        sku={sku}
                        disabled={redeeming || OrbsBalance === null || OrbsBalance < sku.amount}
                        onRedeem={async () => {
                            setRedeeming(true);

                            try {
                                await processRedeem({ skuId: sku.id, skuName: sku.name });
                            } finally {
                                setRedeeming(false);
                            }
                        }}
                    />
                </div>
            ))}
        </React.Fragment>
    );
};

export default definePlugin({
    name: "QuickOrbRedeem",
    description: "Adds a button to quickly redeem Nitro Credits when viewing the amount of Orbs you have.",
    authors: [
        {
            id: 644298972420374528n,
            name: "Nick"
        }
    ],
    patches: [
        {
            find: "hasDiscoveryClick:",
            replacement: {
                match: /(.ShopIcon,.{0,50}}\),)(\(0)/,
                replace: "$1$self.ButtonSection(),$2"
            }
        }
    ],
    flux: {
        async VIRTUAL_CURRENCY_BALANCE_FETCH_SUCCESS({ balance }) {
            OrbsBalance = balance ?? null;
            LOG.log("Fetched Orbs balance:", OrbsBalance);
        },
        async VIRTUAL_CURRENCY_BALANCE_UPDATE({ balance }) {
            OrbsBalance = balance ?? null;
            LOG.log("Updated Orbs balance:", OrbsBalance);
        }
    },
    start() {
        fetchSkuPrices().catch(err => {
            LOG.error("Failed to fetch SKU prices:", err);
        });
    },
    ButtonSection
});