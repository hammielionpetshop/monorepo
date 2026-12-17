/**
 * Pesan saat PO Internal / Transfer Masuk ditolak karena cabang akun berbeda dengan cabang
 * tujuan. Terjadi pada kasir yang sedang bertugas di cabang tambahan: POS mengikuti cabang yang
 * dipilih, sedangkan pemeriksaan transfer mengikuti cabang di akunnya. Pesannya menyebut kedua
 * cabang, alasannya, dan siapa yang bisa membantu.
 */
function branchLabel(name: string | null | undefined): string {
  return name?.trim() || 'cabang lain'
}

export function createTransferBranchDeniedMessage(
  accountBranchName: string,
  destinationBranchName: string | null | undefined,
): string {
  const destination = branchLabel(destinationBranchName)
  return (
    `PO ini untuk ${destination}, sedangkan akun Anda terdaftar di ${accountBranchName}. ` +
    'PO Internal hanya bisa dibuat untuk cabang tempat akun Anda terdaftar, walaupun Anda diberi akses bertugas di cabang lain. ' +
    `Yang bisa dilakukan: minta kasir ${destination}, GM, atau Owner membuat PO ini.`
  )
}

export function receiveTransferBranchDeniedMessage(
  accountBranchName: string,
  destinationBranchName: string | null | undefined,
): string {
  const destination = branchLabel(destinationBranchName)
  return (
    `Kiriman ini untuk ${destination}, sedangkan akun Anda terdaftar di ${accountBranchName}. ` +
    'Kiriman hanya bisa diterima oleh akun yang terdaftar di cabang tujuan, walaupun Anda diberi akses bertugas di sana. ' +
    `Yang bisa dilakukan: minta kasir ${destination}, GM, atau Owner menerima kiriman ini.`
  )
}
