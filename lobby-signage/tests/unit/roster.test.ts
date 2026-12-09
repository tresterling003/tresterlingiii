import { describe, expect, it } from 'vitest';
import { parseTable } from '../../src/shared/design';
import { athleteLine, gradeLabel, matchPhoto, readRoster } from '../../src/shared/roster';

describe('readRoster', () => {
  it('reads a roster with headings in any order', () => {
    const r = readRoster(parseTable('Name\tNo.\tPos.\tGr.\tHt.\nJordan Smith\t3\tGuard\t12\t6\'2"\nAlex Johnson\t#12\tForward\tjr\t6-5\n\n'));
    expect(r.hadHeadings).toBe(true);
    expect(r.athletes).toEqual([
      { number: '3', name: 'Jordan Smith', position: 'Guard', grade: 'Sr.', height: '6\'2"' },
      { number: '12', name: 'Alex Johnson', position: 'Forward', grade: 'Jr.', height: '6-5' },
    ]);
    expect(r.found).toEqual(['number', 'name', 'position', 'grade', 'height']);
  });

  it('joins first and last name columns and flips "Last, First"', () => {
    const a = readRoster(parseTable('First,Last,Jersey\nMaya,Ortiz,7')).athletes;
    expect(a[0]).toMatchObject({ name: 'Maya Ortiz', number: '7' });
    const b = readRoster(parseTable('Player,#\n"Brown, Ava",21')).athletes;
    expect(b[0]).toMatchObject({ name: 'Ava Brown', number: '21' });
  });

  it('guesses the columns when there is no heading row', () => {
    const r = readRoster(parseTable('23\tChris Lee\tCenter\tSr\n4\tSam Patel\tGuard\tSo\n15\tRiley Green\tForward\t10'));
    expect(r.hadHeadings).toBe(false);
    expect(r.athletes[0]).toEqual({ number: '23', name: 'Chris Lee', position: 'Center', grade: 'Sr.', height: '' });
    expect(r.athletes[2].grade).toBe('So.');
  });

  it('skips rows without a name and handles nothing pasted', () => {
    expect(readRoster(parseTable('#,Name\n5,\n6,Kai Young')).athletes.map((a) => a.name)).toEqual(['Kai Young']);
    expect(readRoster([]).athletes).toEqual([]);
  });
});

describe('roster helpers', () => {
  it('labels grades', () => {
    expect(gradeLabel('9')).toBe('Fr.');
    expect(gradeLabel('SO')).toBe('So.');
    expect(gradeLabel('Senior')).toBe('Senior');
  });

  it('builds the spotlight line', () => {
    expect(athleteLine({ number: '1', name: 'A B', position: 'Setter', grade: 'Jr.', height: '' })).toBe('Jr. · Setter');
  });

  it('matches photos by name first, then by number', () => {
    const photos = [
      { id: 'a', file_name: 'IMG_2023.jpg' },
      { id: 'b', file_name: '12.png' },
      { id: 'c', file_name: 'jordan-smith-headshot.JPG' },
      { id: 'd', file_name: 'Peña_Luis.jpeg' },
    ];
    const athlete = (name: string, number: string) => ({ name, number, position: '', grade: '', height: '' });
    expect(matchPhoto(athlete('Jordan Smith', '3'), photos)?.id).toBe('c');
    expect(matchPhoto(athlete('Alex Johnson', '12'), photos)?.id).toBe('b');
    expect(matchPhoto(athlete('Luis Peña', ''), photos)?.id).toBe('d');
    expect(matchPhoto(athlete('Kai Young', '20'), photos)).toBeNull();
    expect(matchPhoto(athlete('Kai Young', '2023'), photos)).toBeNull();
    expect(matchPhoto(athlete('Kai Young', '12'), [{ id: 'x', file_name: 'IMG_0012.jpg' }])).toBeNull();
    expect(matchPhoto(athlete('Kai Young', '7'), [{ id: 'y', file_name: '07 - Kai.jpg' }])?.id).toBe('y');
  });
});
