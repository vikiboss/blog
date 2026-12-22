'use client'

import CountUpModule, { type CountUpProps } from 'react-countup'

const CountUp =
  typeof CountUpModule === 'function'
    ? CountUpModule
    : (CountUpModule as unknown as { default: typeof CountUpModule }).default

export function ClientCounterUp(props: CountUpProps) {
  return <CountUp duration={1} start={0} {...props} />
}
