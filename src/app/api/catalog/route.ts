import { NextResponse } from "next/server";
import { SimcloudError, simcloudRequest } from "@/lib/simcloud";

type DataProduct = {
  product_id: number;
  network: string;
  network_name?: string;
  description: string;
  groupname?: string;
  amount: number | string;
  sellvalue?: number | string;
};
type VoucherProduct = {
  product_id: number;
  voucher_type: string;
  slug?: string;
  default_amount?: number;
  available_amounts: number[];
  logo_url?: string | null;
};
type CatalogueResponse<T> = {
  status: string;
  products?: T[];
  message?: string;
};

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const [dataResult, voucherResult] = await Promise.all([
      simcloudRequest<CatalogueResponse<DataProduct>>("/api/data.php?products=1"),
      simcloudRequest<CatalogueResponse<VoucherProduct>>("/api/vas.php"),
    ]);

    if (dataResult.status !== "success" || voucherResult.status !== "success") {
      return NextResponse.json(
        { error: "The live product catalogue is temporarily unavailable." },
        { status: 502 },
      );
    }

    const dataProducts = Array.isArray(dataResult.products)
      ? dataResult.products
          .filter(
            (item) =>
              Number.isInteger(item.product_id) &&
              typeof item.network === "string" &&
              typeof item.description === "string" &&
              Number.isFinite(Number(item.amount)) &&
              Number.isFinite(Number(item.sellvalue ?? item.amount)),
          )
          .map((item) => ({
            ...item,
            amount: Number(item.amount),
            sellvalue: Number(item.sellvalue ?? item.amount),
          }))
      : [];

    const voucherProducts = Array.isArray(voucherResult.products)
      ? voucherResult.products.filter(
          (item) =>
            Number.isInteger(item.product_id) &&
            typeof item.voucher_type === "string" &&
            Array.isArray(item.available_amounts) &&
            item.available_amounts.every((amount) => Number.isFinite(amount) && amount > 0),
        )
      : [];

    return NextResponse.json(
      {
        data: dataProducts,
        vouchers: voucherProducts,
        updatedAt: new Date().toISOString(),
      },
      {
        headers: {
          "Cache-Control": "public, s-maxage=60, stale-while-revalidate=120",
        },
      },
    );
  } catch (error) {
    const status = error instanceof SimcloudError ? error.statusCode : 502;
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Unable to load the SIMcloud catalogue.",
      },
      { status: status >= 400 && status < 600 ? status : 502 },
    );
  }
}
