import assert from 'node:assert/strict';
import {parseCSV,fromGrid,exportGrid,toCSV,columns} from './inauguration-data.js';
const source='CONTACT OK,Surname,First Name,Guest Type,Invité par,Email Address,-,Instagram,*,Phone Number,.,Comment,RSVP,+1\r\n"OK\nrelancer",Garcia,Noémie,Artiste,Bruce,"2 ADRESSES :\nnoemie@example.com\nnoemie@hotmail.fr",checked,insta,checked,+33612345678,,"Chanteuse, artiste",,+1\r\nOK,Test,Marie,Marque,Loic,marie@example.com,checked,,,,,,Oui,\r\nOK,Élève,,,,\r\n';
const result=fromGrid(parseCSV(source));assert.equal(result.length,3);assert.equal(result[0].name,'Noémie Garcia');assert.equal(result[0].email,null);assert.equal(result[0].details.emails.length,2);assert.equal(result[0].details.comment,'Chanteuse, artiste');assert.equal(result[0].response,null);assert.equal(result[1].response,'yes');assert.equal(result[2].response,null);
assert.equal(fromGrid(parseCSV(toCSV([columns.map(c=>c[0]),['OK','Exemple','Jeanne','Marque','Bruce','j@example.fr']])))[0].email,'j@example.fr');
assert.match(toCSV([['=1+1','+336','@SUM(A1)','-2']]),/'=1\+1/);assert.throws(()=>parseCSV('Surname\n"broken'));
const exported=exportGrid([{name:'Contact papier',response:null,details:{}},{name:'Marie Test',email:'m@example.fr',response:'yes',details:{first_name:'Marie',surname:'Test'}}]);assert.equal(exported[1][1],'Contact papier');assert.equal(exported[2][12],'Oui');
console.log('Invitation parser, multiline CSV, validation, RSVP distinction and export checks passed');
