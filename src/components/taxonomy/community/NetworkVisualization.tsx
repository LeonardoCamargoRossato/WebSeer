import { useEffect, useRef } from 'react';
import { forceCenter, forceCollide, forceLink, forceManyBody, forceSimulation, forceX, forceY, schemeTableau10, select, zoom, zoomIdentity, type SimulationLinkDatum, type SimulationNodeDatum } from 'd3';
import type { CommunityRun } from '../../../features/taxonomy/community/types';
import type { GraphArtifact, GraphEdge, GraphNode } from '../../../features/taxonomy/graph/types';

type LayoutMode = 'force' | 'community' | 'meta';
type Props = { graph: GraphArtifact; run: CommunityRun; mode: LayoutMode; aggregateBy: 'count' | 'weight'; showLabels: boolean; selectedNodeId: string; onSelectNode: (nodeId: string) => void; onSelectEdge: (edgeId: string) => void; en: boolean };
type DisplayNode = SimulationNodeDatum & { id: string; label: string; communityId: string; frequency: number; memberNodeIds: string[] };
type DisplayLink = SimulationLinkDatum<DisplayNode> & { id: string; source: string | DisplayNode; target: string | DisplayNode; weight: number; originalEdgeId?: string };

function downloadSvg(svg: SVGSVGElement) {
  const clone = svg.cloneNode(true) as SVGSVGElement;
  clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  const blob = new Blob([new XMLSerializer().serializeToString(clone)], { type: 'image/svg+xml;charset=utf-8' });
  const url = URL.createObjectURL(blob); const anchor = document.createElement('a'); anchor.href = url; anchor.download = 'webseer-community-network.svg'; anchor.click(); window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function NetworkVisualization({ graph, run, mode, aggregateBy, showLabels, selectedNodeId, onSelectNode, onSelectEdge, en }: Props) {
  const svgRef = useRef<SVGSVGElement>(null); const zoomRef = useRef<ReturnType<typeof zoom<SVGSVGElement, unknown>> | null>(null); const width = 960; const height = 620;
  useEffect(() => {
    const svgElement = svgRef.current; if (!svgElement) return;
    const svg = select(svgElement); svg.selectAll('*').remove();
    const baseNodes: DisplayNode[] = graph.nodes.map((node) => ({ id: node.id, label: node.label, communityId: run.partition[node.id] ?? 'unassigned', frequency: node.absoluteFrequency, memberNodeIds: [node.id] }));
    let nodes = baseNodes; let links: DisplayLink[];
    if (mode === 'meta') {
      const communities = [...new Set(baseNodes.map((node) => node.communityId))];
      nodes = communities.map((communityId) => { const members = baseNodes.filter((node) => node.communityId === communityId); return { id: communityId, label: `${en ? 'Community' : 'Comunidade'} ${communityId.replace('community:', '')}`, communityId, frequency: members.reduce((sum, node) => sum + node.frequency, 0), memberNodeIds: members.map((node) => node.id) }; });
      const weights = new Map<string, { count: number; weight: number }>();
      for (const edge of graph.edges) { const left = run.partition[edge.source]; const right = run.partition[edge.target]; if (!left || !right || left === right) continue; const key = [left, right].sort().join('|'); const current = weights.get(key) ?? { count: 0, weight: 0 }; current.count++; current.weight += edge.weight; weights.set(key, current); }
      links = [...weights].map(([key, value]) => { const [source, target] = key.split('|'); return { id: `community-edge:${key}`, source, target, weight: aggregateBy === 'count' ? value.count : value.weight }; });
    } else {
      links = graph.edges.map((edge) => ({ id: edge.id, source: edge.source, target: edge.target, weight: edge.weight, originalEdgeId: edge.id }));
    }
    const communityIds = [...new Set(nodes.map((node) => node.communityId))].sort((a, b) => a.localeCompare(b, 'und'));
    const colors = new Map(communityIds.map((id, index) => [id, schemeTableau10[index % schemeTableau10.length]]));
    const root = svg.append('g').attr('class', 'communityNetworkRoot');
    const zoomBehavior = zoom<SVGSVGElement, unknown>().scaleExtent([0.25, 5]).on('zoom', (event) => root.attr('transform', event.transform.toString())); zoomRef.current = zoomBehavior; svg.call(zoomBehavior);
    const radius = (node: DisplayNode) => Math.min(18, 5 + Math.sqrt(Math.max(0, node.frequency)));
    const linkSelection = root.append('g').attr('stroke', '#64748b').attr('stroke-opacity', 0.48).selectAll<SVGLineElement, DisplayLink>('line').data(links, (item) => item.id).join('line')
      .attr('stroke-width', (item) => Math.max(1, Math.min(8, Math.sqrt(Math.max(0.1, item.weight)))))
      .attr('tabindex', 0).attr('role', 'button').attr('aria-label', (item) => `${en ? 'Connection weight' : 'Peso da conexão'} ${item.weight.toPrecision(4)}`)
      .on('click', (_event, item) => { if (item.originalEdgeId) onSelectEdge(item.originalEdgeId); });
    const nodeSelection = root.append('g').selectAll<SVGGElement, DisplayNode>('g').data(nodes, (item) => item.id).join('g')
      .attr('tabindex', 0).attr('role', 'button').attr('aria-label', (item) => `${item.label}; ${en ? 'community' : 'comunidade'} ${item.communityId.replace('community:', '')}`)
      .on('click', (event, item) => { event.stopPropagation(); onSelectNode(mode === 'meta' ? item.id : item.id); })
      .on('keydown', (event, item) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); onSelectNode(item.id); } });
    nodeSelection.append('circle').attr('r', radius).attr('fill', (item) => colors.get(item.communityId) ?? '#64748b')
      .attr('stroke', (item) => item.id === selectedNodeId || item.memberNodeIds.includes(selectedNodeId) ? '#0f172a' : '#fff')
      .attr('stroke-width', (item) => item.id === selectedNodeId || item.memberNodeIds.includes(selectedNodeId) ? 4 : 1.5);
    if (showLabels) nodeSelection.append('text').text((item) => item.label).attr('x', (item) => radius(item) + 4).attr('y', 4).attr('font-size', 11).attr('fill', '#0f172a').attr('paint-order', 'stroke').attr('stroke', '#fff').attr('stroke-width', 3).attr('stroke-linejoin', 'round');
    const simulation = forceSimulation<DisplayNode>(nodes).force('link', forceLink<DisplayNode, DisplayLink>(links).id((item) => item.id).distance((item) => 55 + 16 / Math.max(0.2, Math.sqrt(item.weight))).strength(0.45))
      .force('charge', forceManyBody().strength(mode === 'meta' ? -380 : -125)).force('center', forceCenter(width / 2, height / 2)).force('collision', forceCollide<DisplayNode>().radius((item) => radius(item) + 8));
    if (mode === 'community') {
      const centers = new Map(communityIds.map((communityId, index) => { const angle = (2 * Math.PI * index) / Math.max(1, communityIds.length); return [communityId, [width / 2 + 250 * Math.cos(angle), height / 2 + 210 * Math.sin(angle)]] as const; }));
      simulation.force('community-x', forceX<DisplayNode>((item) => centers.get(item.communityId)?.[0] ?? width / 2).strength(0.06)).force('community-y', forceY<DisplayNode>((item) => centers.get(item.communityId)?.[1] ?? height / 2).strength(0.06));
    }
    simulation.on('tick', () => {
      linkSelection.attr('x1', (item) => (item.source as DisplayNode).x ?? width / 2).attr('y1', (item) => (item.source as DisplayNode).y ?? height / 2).attr('x2', (item) => (item.target as DisplayNode).x ?? width / 2).attr('y2', (item) => (item.target as DisplayNode).y ?? height / 2);
      nodeSelection.attr('transform', (item) => `translate(${item.x ?? width / 2},${item.y ?? height / 2})`);
    });
    return () => { simulation.stop(); svg.on('.zoom', null); zoomRef.current = null; };
  }, [graph, run, mode, aggregateBy, showLabels, selectedNodeId, onSelectNode, onSelectEdge, en]);

  const reset = () => { if (svgRef.current && zoomRef.current) select(svgRef.current).transition().duration(250).call(zoomRef.current.transform, zoomIdentity); };
  const fullscreen = () => { const target = svgRef.current?.closest('.taxonomyNetworkFrame') as HTMLElement | null; if (target?.requestFullscreen) void target.requestFullscreen(); };
  return <div className="taxonomyNetworkFrame"><div className="taxonomyNetworkToolbar"><button onClick={reset}>{en ? 'Reset / Fit' : 'Centralizar / Ajustar'}</button><button onClick={fullscreen}>{en ? 'Fullscreen' : 'Tela cheia'}</button><button onClick={() => svgRef.current && downloadSvg(svgRef.current)}>{en ? 'Export SVG' : 'Exportar SVG'}</button></div><svg ref={svgRef} className="taxonomyCommunitySvg" viewBox={`0 0 ${width} ${height}`} role="img" aria-label={en ? 'Interactive lexical network; positions are visual only' : 'Rede lexical interativa; posições são apenas visuais'} /></div>;
}

export type { LayoutMode };
