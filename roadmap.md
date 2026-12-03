# UK Planning Constraints x Housing Cost Visualiser

An MVP for England that maps planning constraints and housing costs by Middle Layer Super Output Area (MSOA) and estimates a directional planning premium.

## 1. Data pipeline and Planning Constraint Intensity

- [x] 1.1 Download ONS median house prices, MSOA boundaries and 12 planning constraint layers <!-- size: L -->
- [x] 1.2 Join house prices and planning constraint measures to MSOA boundaries <!-- size: L -->
- [x] 1.3 Compute the Planning Constraint Intensity (PCI) score and per-constraint contributions using regression weights or calibrated defaults <!-- size: L -->
- [x] 1.4 Add a quarterly GitHub Actions workflow to run the pipeline and upload processed artifacts <!-- size: M -->

## 2. Interactive map

- [x] 2.1 Map median house prices and PCI scores with toggleable constraint overlays <!-- size: L -->
- [x] 2.2 Add postcode search and shareable links to individual MSOAs and map colour modes <!-- size: M -->
- [x] 2.3 Show per-constraint PCI contributions and estimate counterfactual house prices in the what-if calculator <!-- size: M -->

## 3. National map data

- [x] 3.1 Add PMTiles support to the map and scripts to generate tiles and upload them to Cloudflare R2 <!-- size: L -->
- [ ] 3.2 Replace placeholder map geometry with real MSOA GeoJSON or PMTiles once pipeline outputs are available <!-- size: M -->

## Garden Design roadmap

Project context is tracked in [NOI-79](https://linear.app/noein-pm/issue/NOI-79/explore-procedural-garden-concept-design-and-automated-cost-estimation).

### 1. Repository audit and foundation

- [x] Review W7 at commit `6653719`. The existing Next.js, React and Vitest app is the foundation. Both tools now live in the W7 workspace.
- [x] Keep the planning constraints tool, sample data, MSOA deep links and pipeline. Both tools run in one app behind a shared dashboard header. Planning uses `/` and Garden Design uses `/garden`.
- [x] Reuse the app shell and React error boundary. The map lifecycle and postcode search are available for later aerial capture. MSOA geometry is for planning context only. Postcode search is approximate.
- [x] Review H10's placement preview and world/rendering split as interaction and architecture references. Garden Design uses independently implemented geometry, controls and 3D rendering.
- [x] Review the supplied PlaceMaker archive and [upstream project](https://github.com/jackwrichards/placemaker). Its area-to-recipe workflow informs the choice of zone types and placement controls. Garden Design uses its own generators and assets.

### 2. Site capture

- [x] Trace a simple boundary on a local metre grid or use known rectangular dimensions.
- [x] Validate boundaries and zones, measure plan dimensions, area and perimeter, and support redraw, draft-point undo and retained areas.
- [x] Locate plots on a UK or Italy map and trace or import a parcel. Add live Italian cadastral lookup and mapped or traced building exclusions.
- [ ] Add a hosted UK parcel source where licensing permits. Select and document a licensed aerial imagery source with reliable scale and required attribution. Establish a geographic-to-local-metre transform before tracing against imagery.
- [ ] Add existing tree markers and georeferenced GeoJSON export.

### 3. Procedural concepts

- [x] Add manually editable lawn, planting, patio, pathway, recreation and retained zones.
- [x] Place trees, shrubs and benches with repeatable seeded rules and editable density, spacing and surface materials.
- [x] Generate live alternatives inside the selected site boundary, cutting out buildings and retained areas. Show isometric and plan views with the same geometry.
- [ ] Expose Refresh, Redesign and Transformation as intervention levels and preserve fixed access points.

### 4. Cost estimation

- [x] Derive surface area in m², optional perimeter edging in m and elements by count. Apply editable GBP rates and a percentage allowance.
- [ ] Compare alternatives with estimate ranges, dated regional rates, labour breakdown and explicit assumptions.

### 5. Commercial proposal

- [ ] Generate a client-facing PDF with existing and proposed plans, a preliminary bill of quantities and the assumptions requiring survey verification.
- [ ] Prepare ten sample proposals and validate plausibility and estimate usefulness with two or three UK landscaping firms before commercial rollout.
