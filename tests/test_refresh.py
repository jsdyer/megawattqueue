from datetime import date
import unittest
from unittest.mock import patch
from scripts import refresh as r

ROW = ['Active','P999999 New','123-East',None,'Connection','Solar, Data Load',2,None,'No',
       date(2026,12,1),35,40,'Under Review',None,5,None,None,None,'Note']
INDEX = b'<a href="/assets/November-2024-Project-List.xlsx">New</a>'
LOADS = '<li>P2929 Alpha Data Centre – 1,200 MW</li>'.encode()

class RefreshTests(unittest.TestCase):
    def test_combination_project(self):
        with patch.dict(r.CONFIG,minimum_list_rows=1):
            p=r.extract(iter([r.FIELDS,ROW]))[0]
            self.assertEqual(p['changes'],[[1,40,'Under Review'],[2,5,None],[3,None,'Note']])
            self.assertFalse(p['included'])
            self.assertEqual(p['applied'],'2026-12-01')

    def test_invalid(self):
        for sample in [[r.FIELDS,ROW,ROW],[r.FIELDS,ROW],[r.FIELDS[:-1],ROW]]:
            with self.assertRaises(ValueError):
                r.extract(iter(sample))
        with self.assertRaises(ValueError):
            r.Catalog().feed('<a href="https://other.com/assets/January-2027-Project-List.xlsx">')
        with patch.object(r,'download',return_value=INDEX),self.assertRaises(ValueError):
            r.collect({'latest':'2026-12'})

    def test_same_month_correction_retains_earlier_observations(self):
        with patch.object(r,'download',side_effect=[INDEX,LOADS,b'old',INDEX,LOADS,b'new',INDEX,LOADS,b'new']), \
             patch.object(r,'parse',return_value=[r.project(ROW,2)]):
            old=r.collect({})
            current=r.collect(old)
            first=current['months']['2024-11']['earlier'][0]
            self.assertEqual(first,old['months']['2024-11'])
            self.assertEqual(r.collect(current),current)
            self.assertEqual(current['contracts'][0]['mw'],{'P2929':1200})
