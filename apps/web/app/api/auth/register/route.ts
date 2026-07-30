import { NextResponse } from "next/server";

export async function POST() {
  return NextResponse.json(
    { error: "客户自助注册已停用，请购买软件激活码" },
    { status: 410 }
  );
}
