"use client"

export default function GlobalError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <html lang="th">
      <body style={{ fontFamily: "system-ui, sans-serif", padding: 32, textAlign: "center" }}>
        <h1 style={{ fontSize: 18 }}>เกิดข้อผิดพลาด</h1>
        <p style={{ color: "#666", fontSize: 14 }}>ลองโหลดหน้าใหม่ ถ้ายังเป็นอยู่แจ้งผู้ดูแลระบบ{error.digest ? ` (รหัส ${error.digest})` : ""}</p>
        <button onClick={reset} style={{ padding: "8px 16px" }}>
          ลองใหม่
        </button>
      </body>
    </html>
  )
}
