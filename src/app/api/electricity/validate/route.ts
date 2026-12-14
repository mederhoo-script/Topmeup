import { NextRequest, NextResponse } from "next/server";
import { SimcloudError, simcloudRequest } from "@/lib/simcloud";

type MeterCheckResponse = {
  status: "success" | "unsupported" | "unknown" | "error";
  message?: string;
  meter_number?: string;
  supported?: boolean | null;
  provider?: string | null;
};

export async function POST(request: NextRequest) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "A valid JSON body is required." }, { status: 400 });
  }

  const meterNumber =
    body && typeof body === "object" && "meterNumber" in body &&
    typeof body.meterNumber === "string"
      ? body.meterNumber.replace(/[\s-]/g, "")
      : "";

  if (!/^\d{1,30}$/.test(meterNumber)) {
    return NextResponse.json(
      { error: "Enter a valid meter number using digits only." },
      { status: 400 },
    );
  }

  try {
    const result = await simcloudRequest<MeterCheckResponse>(
      `/api/electricity.php?meter_number=${encodeURIComponent(meterNumber)}`,
    );

    if (!["success", "unsupported", "unknown"].includes(result.status)) {
      return NextResponse.json(
        { error: result.message || "The meter could not be checked." },
        { status: 502 },
      );
    }

    return NextResponse.json({
      status: result.status,
      supported: result.supported ?? null,
      provider: result.provider ?? null,
      meterNumber: result.meter_number ?? meterNumber,
      message: result.message ?? "Meter check completed.",
    });
  } catch (error) {
    const status = error instanceof SimcloudError ? error.statusCode : 502;
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "The meter validation service is unavailable.",
      },
      { status: status >= 400 && status < 600 ? status : 502 },
    );
  }
}
