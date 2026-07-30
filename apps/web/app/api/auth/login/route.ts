import { NextResponse } from "next/server";

export async function POST() {
  return NextResponse.json(
    { error: "客户账号登录已停用，请使用软件激活码" },
    { status: 410 }
  );
}
