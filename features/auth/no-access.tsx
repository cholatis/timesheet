import { Button } from "@/components/ui/button"

export function NoAccess() {
  return (
    <main className="flex min-h-svh items-center justify-center p-6">
      <div className="flex max-w-sm flex-col items-center gap-4 text-center">
        <h1 className="text-lg font-semibold">ไม่มีสิทธิ์ใช้งาน</h1>
        <p className="text-sm text-muted-foreground">
          บัญชีของคุณยังไม่ถูกเปิดใช้งาน หรือถูกปิดการใช้งาน กรุณาติดต่อผู้ดูแลระบบ
        </p>
        <form action="/auth/signout" method="post">
          <Button type="submit" variant="outline">
            ออกจากระบบ
          </Button>
        </form>
      </div>
    </main>
  )
}
