import { useMemo } from 'react';
import { createPortal } from 'react-dom';
import { Marker } from 'react-leaflet';
import { DomEvent, divIcon } from 'leaflet';
import type { LeafletMouseEvent } from 'leaflet';
import { ProbePin } from './ProbePin';
import type { ProbePinProps } from './ProbePin';
import type { ProbeData } from './types';

export interface ProbeMarkerProps extends ProbePinProps {
  onClick?: (probe: ProbeData, event?: LeafletMouseEvent) => void;
}

// Componente client-side: renderizar dentro do MapContainer e ChakraProvider.
export function ProbeMarker({ onClick, ...props }: ProbeMarkerProps) {
  const { probe, showRainfall = true } = props;

  const container = useMemo(() => {
    const element = document.createElement('div');
    Object.assign(element.style, {
      position: 'absolute',
      bottom: '0',
      left: '50%',
      transform: 'translateX(-50%)',
      width: '64px',
      display: 'flex',
      justifyContent: 'center',
      cursor: 'pointer',
    });
    return element;
  }, []);

  const icon = useMemo(() => {
    const height = showRainfall ? 87 : 60;
    return divIcon({
      html: container,
      className: 'brsense-probe-marker',
      iconSize: [64, height],
      iconAnchor: [32, height],
      popupAnchor: [0, -height],
    });
  }, [container, showRainfall]);

  return (
    <>
      <Marker
        position={[probe.latitude, probe.longitude]}
        icon={icon}
        title={probe.name}
        keyboard
        eventHandlers={{
          click: (event) => {
            DomEvent.stopPropagation(event);
            onClick?.(probe, event);
          },
        }}
      />
      {createPortal(<ProbePin {...props} />, container)}
    </>
  );
}
