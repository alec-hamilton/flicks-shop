-- Once a member, always a member (ADR-0003): no Staff function can delete a Member, since Staff
-- server code connects as shop_staff and shop_staff can't. It still reads, adds and updates them.
-- An erasure request is handled by hand, as ADR-0003 says, not by the admin.

revoke delete on shop.member from shop_staff;

comment on role shop_staff is
  'The app''s role for Staff server code. Reads and writes member data in shop and the catalogue '
  'in public, but never deletes a Member (ADR-0003).';
