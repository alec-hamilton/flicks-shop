-- An adjustment, a credit or a charge Staff add by hand, always says why, so every change to a
-- Balance is explainable. The transform writes only opening entries, so no legacy entry breaks it.

alter table shop.balance_entry
  add constraint balance_entry_adjustment_has_a_note
    check (kind <> 'adjustment' or btrim(coalesce(note, '')) <> '');

comment on column shop.balance_entry.note is
  'What Staff wrote about the entry, such as that a payment was an online top-up. Every '
  'adjustment has one, saying why.';
