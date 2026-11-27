"""Convert the attendee Excel file into clean seed JSON for the app.
Cleaning rules come from the dataset's own 'Read me' sheet:
- drop exact repeats of the same stable ID (import retries)
- keep the latest status version per registration
"""
import json, sys, pandas as pd

src, out = sys.argv[1], sys.argv[2]
x = pd.read_excel(src, sheet_name=None)

def recs(df, key=None, cols=None):
    if key: df = df.drop_duplicates(subset=[key])
    if cols: df = df[cols]
    df = df.copy()
    for c in df.columns:
        if pd.api.types.is_datetime64_any_dtype(df[c]):
            df[c] = df[c].dt.strftime('%Y-%m-%dT%H:%M:%S')
    return json.loads(df.to_json(orient='records', date_format='iso'))

camps = recs(x['Campaigns'], 'campaign_id')
dm = x['Daily Marketing'].drop_duplicates('activity_id')
plan_budget = {r['campaign_id']: 0 for r in camps}
for c in camps:
    c['status'] = 'active'
    c['budget_inr'] = int(round(dm[dm.campaign_id == c['campaign_id']].marketing_spend_inr.sum() * 1.0, -3))
    c['notes'] = ''

rh = x['Registration History'].drop_duplicates('history_id').sort_values('effective_at')
latest = rh.groupby('registration_id').last()['status'].to_dict()
regs = recs(x['Registrations'], 'registration_id',
            ['registration_id','person_id','campaign_id','registered_at'])
for r in regs: r['status'] = latest.get(r['registration_id'], 'interested')

seed = {
  'event': recs(x['Event'])[0],
  'targets': recs(x['Targets']),
  'campaigns': camps,
  'daily': recs(dm, None, ['activity_id','campaign_id','activity_date','impressions','clicks','reported_reach',
                           'landing_page_sessions','registration_starts','marketing_spend_inr']),
  'people': recs(x['People'], 'person_id', ['person_id','person_type','first_seen_at','first_touch_source','first_campaign_id']),
  'engagement': recs(x['Interest and Engagement'], 'interaction_id', ['interaction_id','person_id','campaign_id','occurred_at','event_type']),
  'registrations': regs,
  'regHistory': recs(rh, None, ['history_id','registration_id','status','effective_at']),
  'checkins': recs(x['Check-ins'], 'event_id', ['event_id','person_id','registration_id','campaign_id','occurred_at','result','verification','source']),
  'owners': sorted({(r['owner_id'], r['owner_name']) for r in x['Campaigns'].dropna(subset=['owner_id']).to_dict('records')}),
  'tasks': [],
}
seed['owners'] = [{'owner_id': a, 'owner_name': b} for a, b in seed['owners']]
json.dump(seed, open(out, 'w'), separators=(',', ':'))
for k, v in seed.items():
    print(k, len(v) if isinstance(v, list) else '')
