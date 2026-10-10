-- The bookkeeping of judgement calls. The transform puts each one on a review list with a
-- default decision, so the run never waits for a person. A filled-in list saved as an override
-- file is applied by every later run.

create table pipeline.review_list_row (
  id bigint generated always as identity primary key,
  -- The list's name, e.g. junk-looking-titles-with-copies, as pipeline/reviewLists.ts lists it.
  list text not null,
  -- The facts a reviewer needs, keyed by the list's column names.
  facts jsonb not null,
  default_decision text not null
);

comment on table pipeline.review_list_row is
  'A row of a review list: the facts a reviewer needs and the decision taken unless an '
  'override file says otherwise. The transform writes each list out as a CSV.';

create table pipeline.invalid_override (
  id bigint generated always as identity primary key,
  -- Its name in the overrides folder.
  file text not null,
  -- As a spreadsheet numbers it: the header is row 1. Null for a problem with the whole file.
  row_in_file integer,
  problem text not null
);

comment on table pipeline.invalid_override is
  'Problems with the override files, which fail the run. An invalid row decides nothing.';
