import { NextRequest, NextResponse } from 'next/server'
import { cookies } from 'next/headers'
import { verifyAccessTokenCached } from '@/lib/auth-cache'
import { getPosBranchId } from '@/lib/pos-branch'
import { ONGKIR_KIND } from '@/lib/ongkir'
import { GROOMING_TAB_KINDS } from '@/lib/product-kind'
import {
  db,
  products,
  productBarcodes,
  productPrices,
  productUomCosts,
  productUomConversions,
  productStocks,
  unitsOfMeasure,
  eq,
  and,
  or,
  ne,
  inArray,
  notInArray,
  sql,
  count,
} from '@/lib/db'
import { productSearchCondition } from '@/lib/product-search'
import { getReservedStockBase } from '@/lib/services/stock-reservation'

export const dynamic = 'force-dynamic'

const DEFAULT_LIMIT = 20
const MAX_LIMIT = 50

export async function GET(req: NextRequest) {
  const cookieStore = await cookies()
  const token = cookieStore.get('accessToken')?.value
  const payload = token ? await verifyAccessTokenCached(token) : null
  if (!payload) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const { searchParams } = req.nextUrl
  const search   = searchParams.get('search')?.trim() ?? ''
  const barcode  = searchParams.get('barcode')?.trim() ?? ''
  const page     = Math.max(1, parseInt(searchParams.get('page') ?? '1'))
  const limit    = Math.min(MAX_LIMIT, Math.max(1, parseInt(searchParams.get('limit') ?? String(DEFAULT_LIMIT))))
  const branchId = getPosBranchId(payload, cookieStore)

  const searchWhere = barcode
    ? or(
        eq(products.barcode, barcode),
        eq(products.sku, barcode),
        inArray(
          products.id,
          db
            .select({ id: productBarcodes.productId })
            .from(productBarcodes)
            .where(eq(productBarcodes.barcode, barcode))
        )
      )
    : productSearchCondition(search)

  // `stockOnly=1` dipakai layar dokumen stok (PO Internal, transfer, koreksi nota) supaya produk
  // jasa tidak bisa dipilih. Tab Kasir tidak mengirimnya: ongkir tetap dijual dari sana (antar
  // barang), tetapi jasa grooming & hotel tidak pernah tampil — hanya dijual lewat tab Grooming
  // (/api/pos/grooming/services), karena tiap barisnya wajib membawa data kucing & groomer.
  const stockOnly = searchParams.get('stockOnly') === '1'
  // `excludeOngkir=1` dipakai tab Kasir: ongkos kirim kini diisi di langkah Pengiriman (pilih pengantar
  // + nilai ongkir), bukan dari keranjang, supaya tidak ada dua jalan yang bisa membuat ongkir dobel/lupa.
  const excludeOngkir = searchParams.get('excludeOngkir') === '1'
  const whereCondition = and(
    eq(products.isActive, true),
    stockOnly ? eq(products.productKind, 'BARANG') : notInArray(products.productKind, GROOMING_TAB_KINDS),
    excludeOngkir ? ne(products.productKind, ONGKIR_KIND) : undefined,
    searchWhere,
  )

  const [countResult, productList] = await Promise.all([
    db.select({ total: count() }).from(products).where(whereCondition),
    db
      .select({
        id: products.id,
        sku: products.sku,
        barcode: products.barcode,
        name: products.name,
        categoryId: products.categoryId,
        brandId: products.brandId,
        baseUomId: products.baseUomId,
        weightGram: products.weightGram,
        productKind: products.productKind,
        stock: sql<string>`COALESCE(${productStocks.qty}, '0')`,
      })
      .from(products)
      .leftJoin(
        productStocks,
        and(
          eq(products.id, productStocks.productId),
          eq(productStocks.branchId, branchId),
          eq(productStocks.uomId, products.baseUomId)
        )
      )
      .where(whereCondition)
      .orderBy(products.name)
      .limit(limit)
      .offset((page - 1) * limit),
  ])

  const total = countResult[0]?.total ?? 0

  if (!productList.length) {
    return NextResponse.json({ products: [], total: 0, page, totalPages: 0 })
  }

  const productIds = productList.map((p) => p.id)

  const [priceList, conversionList, costList, reservedByProduct] = await Promise.all([
    db
      .select()
      .from(productPrices)
      .where(and(eq(productPrices.branchId, branchId), inArray(productPrices.productId, productIds))),
    db
      .select({
        id: productUomConversions.id,
        productId: productUomConversions.productId,
        uomId: productUomConversions.uomId,
        ratio: productUomConversions.ratio,
        weightGram: productUomConversions.weightGram,
        uomCode: unitsOfMeasure.code,
      })
      .from(productUomConversions)
      .leftJoin(unitsOfMeasure, eq(productUomConversions.uomId, unitsOfMeasure.id))
      .where(inArray(productUomConversions.productId, productIds)),
    db
      .select({
        id: productUomCosts.id,
        productId: productUomCosts.productId,
        branchId: productUomCosts.branchId,
        uomId: productUomCosts.uomId,
        costPrice: productUomCosts.costPrice,
      })
      .from(productUomCosts)
      .where(and(eq(productUomCosts.branchId, branchId), inArray(productUomCosts.productId, productIds))),
    getReservedStockBase(branchId, productIds),
  ])

  const pricesByProduct = new Map<number, typeof priceList>()
  for (const p of priceList) {
    const arr = pricesByProduct.get(p.productId) ?? []
    arr.push(p)
    pricesByProduct.set(p.productId, arr)
  }

  const conversionsByProduct = new Map<number, typeof conversionList>()
  for (const c of conversionList) {
    const arr = conversionsByProduct.get(c.productId) ?? []
    arr.push(c)
    conversionsByProduct.set(c.productId, arr)
  }

  const costsByProduct = new Map<number, typeof costList>()
  for (const cost of costList) {
    const arr = costsByProduct.get(cost.productId) ?? []
    arr.push(cost)
    costsByProduct.set(cost.productId, arr)
  }

  const result = productList.map((p) => ({
    ...p,
    weightGram: p.weightGram != null ? String(p.weightGram) : null,
    stock: p.stock ?? '0',
    reservedQty: String(reservedByProduct.get(p.id) ?? 0),
    prices: (pricesByProduct.get(p.id) ?? []).map((pr) => ({
      ...pr,
      price: String(pr.price),
    })),
    conversions: (conversionsByProduct.get(p.id) ?? []).map((c) => ({
      ...c,
      ratio: c.ratio != null ? String(c.ratio) : null,
      weightGram: c.weightGram != null ? String(c.weightGram) : null,
    })),
    productUomCosts: costsByProduct.get(p.id) ?? [],
  }))

  return NextResponse.json({
    products: result,
    total,
    page,
    totalPages: Math.ceil(total / limit),
  })
}
