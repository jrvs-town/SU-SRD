import { describe, expect, test } from 'bun:test'
import { parseShareSegment, segmentNames, shareSegment } from 'srdtown'
import { publicPath } from '../entityKinds'

// Links already shared must keep resolving through every srdtown bump (ADR-032).
const ID = '0a1b2c3d-4e5f-4789-abcd-ef0123456789'

describe('the share links this site has handed out', () => {
  test('the name as a slug, cut at a word, then twelve hex digits', () => {
    expect(publicPath('pilot', ID, 'Rook Vance')).toBe('/p/pilot/rook-vance-0a1b2c3d4e5f')
    expect(shareSegment(ID, 'The Extremely Long Name Of A Very Old And Storied Crawler')).toBe(
      'the-extremely-long-name-of-a-very-old-0a1b2c3d4e5f'
    )
    expect(shareSegment(ID, '★')).toBe('0a1b2c3d4e5f')
  })

  test('each reads back: a short one as a prefix, a full app id whole', () => {
    expect(parseShareSegment('rook-vance-0a1b2c3d4e5f')).toEqual({
      kind: 'prefix',
      prefix: '0a1b2c3d-4e5f',
    })
    expect(parseShareSegment(ID)).toEqual({ kind: 'id', id: ID })
    expect(segmentNames('rook-vance-0a1b2c3d4e5f', ID)).toBe(true)
    expect(segmentNames('renamed-0a1b2c3d4e5f', ID)).toBe(true)
  })

  test('an older app id that is not a UUID passes through unchanged', () => {
    expect(publicPath('pattern', 'pat-1', 'Tow Rig')).toBe('/p/pattern/pat-1')
    expect(parseShareSegment('pat-1')).toEqual({ kind: 'id', id: 'pat-1' })
  })
})
