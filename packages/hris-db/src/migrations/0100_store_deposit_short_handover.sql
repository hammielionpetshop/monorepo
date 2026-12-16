-- Uang driver Tahap 2: kurang serah titipan toko (sumber DEPOSIT = logistics.store_deposits.id) ditindaklanjuti sama dengan
-- kurang serah uang nota (spec docs/work/specs/2026-12-16-kunci-piutang-lewat-driver-design.md §Tahap 2). Hanya melonggarkan CHECK.
ALTER TABLE "hris"."short_handover_settlements" DROP CONSTRAINT "short_handover_settlements_source";--> statement-breakpoint
ALTER TABLE "hris"."short_handover_settlements" ADD CONSTRAINT "short_handover_settlements_source" CHECK ("hris"."short_handover_settlements"."source" in ('TRUCK', 'SELF', 'DEPOSIT'));--> statement-breakpoint
ALTER TABLE "hris"."other_deductions" DROP CONSTRAINT "other_deductions_money_check_pair";--> statement-breakpoint
ALTER TABLE "hris"."other_deductions" ADD CONSTRAINT "other_deductions_money_check_pair" CHECK (("hris"."other_deductions"."money_check_source" is null) = ("hris"."other_deductions"."money_check_payment_id" is null) and ("hris"."other_deductions"."money_check_source" is null or "hris"."other_deductions"."money_check_source" in ('TRUCK', 'SELF', 'DEPOSIT')));
