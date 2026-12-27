# EPL manager portrait search log - independent archives, 2026-12-28

Searched the current 151 unresolved names in the Internet Archive Advanced Search API using exact quoted full names in title and description fields, restricted to image records. The 13 batched queries returned 378 records. Of these, 28 records had an explicit `licenseurl` and an exact full-name text match, covering 12 manager names; manual metadata review found no usable portrait of the target football manager. No image was downloaded or added.

## Licensed exact-name records reviewed and rejected

| Manager name in query | Catalog evidence | Reason rejected |
|---|---|---|
| Andrew Taylor | Internet Archive records `AndrewJ.StillPhoto`, `AndrewTaylor`, `4i4h9b0`, and `supawork-e641224fb92846c0bd9bf7b7f6a35c09` | Records describe Andrew Taylor Still, unrelated user-uploaded personal photos, or a chimpanzee; none identifies the Sunderland coach. Some licenses are reusable, but the subject is wrong and no reliable creator attribution is present. |
| Eric Black | Middlebury College Athletics records `middsports_football_2004_black`, `middsports_football_2005_black`, `middsports_football_2006_black`; also unrelated university flyer | The athletics records are of an American football player, not the former EPL coach. CC BY 4.0 does not cure the identity mismatch. |
| James Collins | LOC record `loc-baseball-cards-2008677914-james-collins-providence-team-baseball-c` | Public-domain image identifies a 1911 Providence baseball player, not the West Ham/Wolves defender and coach. |
| James Morrison | LOC broadside record `loc-broadsides-ephemer-2020771355-awake-awake-awake-rouse-rouse-rouse-citi` | Public-domain record refers to a person named James Morrison in an 1805 broadside, not the football manager. |
| James Fowler | Densho record `ddr-ajah-4-4` | CC BY-SA 4.0 record documents a funeral at an undertaker named James Fowler; it is not a portrait of the football manager. |
| Mike Jackson | Record `iw163` | CC BY-SA 4.0 record identifies an animator, not the EPL coach. |
| Paul Gallagher | Records `P0101-02-0011`, `I0002-02-5524`, and `chart-narduar` | One item is CC BY-NC-ND 4.0 (adaptation prohibited); the other matches concern unrelated people/music, not the EPL coach. |
| Nathan Jones | Record `charlies-farm-2013_202306` | Public-domain mark applies to a film item starring actor Nathan Jones, not the Luton/Southampton/Stoke manager. |
| Paul Cook | LOC record `loc-baseball-cards-2007683762-paul-cook-louisville-colonels-baseball-c` | Public-domain image identifies an 1888–1889 Louisville baseball player, not the football manager. |
| Paul Williams | Newark police ceremony records `SharpeJames21.`, `SharpeJames26.`, `SharpeJames27.`, `SharpeJames29.`, `SharpeJames30.`, and `SharpeJames31.` | CC BY-NC 4.0 records describe police officers at an award ceremony; they do not establish an image of the Swansea manager. Noncommercial restriction also prevents the intended unrestricted reuse. |
| Paul Hurst | Records `ClubMoralStocklist026-CrossOfTheGoodDeath`, `ClubMoralStocklist043-Propagandum`, and `ClubMoralStocklist045-Pro-breendonk` | These are music/cassette records with CC BY-NC-ND 3.0, which prohibits adaptation; no target-manager portrait. |
| Steve Cooper | Record `KuklaArts143` | CC BY-NC 4.0 image description says Steve Cooper with a vocal group; this is not the football manager and is noncommercial-only. |

## Other access and coverage limits

- Library of Congress `loc.gov/photos` JSON API requests for image search returned HTTP 403, including requests with browser-like headers. The API could not be searched directly in this pass. Internet Archive syndicates some Library of Congress records; the LOC items found through that catalog are the unrelated historical baseball/broadside records listed above.
- No candidate in the records above passed identity confirmation, explicit adaptation permission, creator/credit requirements, and a usable original portrait resolution. Nothing was cut out or published.
- The other 139 unresolved names had no exact full-name, explicitly licensed image record in the reviewed Internet Archive results. This is not proof that no image exists elsewhere; the existing per-name notes in `data/manager-photos.json` retain their prior source-specific reasons and evidence still needed.
- Europeana is already documented in `data/manager-photo-search-2026-12-28.md` and was not repeated. Commons and Openverse were not queried because they remain rate-limited.

## Sources

- [Internet Archive Advanced Search API](https://archive.org/advancedsearch.php)
- [Library of Congress Prints & Photographs Online Catalog API](https://www.loc.gov/photos/?fo=json)
- [LOC James Collins baseball card record](https://www.loc.gov/item/2008677914/)
- [LOC Paul Cook baseball card record](https://www.loc.gov/item/2007683762/)
